alter table public.project_messages
  add column if not exists message_type text not null default 'message'
  check (message_type in ('message', 'approval_request', 'approval_response'));

create or replace function public.request_project_approval(target_project_id text, note text default '')
returns void
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
declare
  target_title text;
  target_status text;
  sender_email text := coalesce((select auth.jwt() ->> 'email'), '');
  sender_name text := coalesce(nullif((select auth.jwt() -> 'user_metadata' ->> 'name'), ''), sender_email);
begin
  if (select auth.uid()) is null
    or coalesce((select auth.jwt() -> 'user_metadata' ->> 'role'), 'freelancer') <> 'freelancer'
    or not public.is_project_shared_with_current_freelancer(target_project_id) then
    raise exception 'You do not have access to request approval for this brief.';
  end if;

  select p.title, p.status into target_title, target_status
  from public.projects p where p.id = target_project_id;
  if target_title is null then raise exception 'Project not found.'; end if;
  if target_status = 'Approved' then raise exception 'This brief is already approved.'; end if;
  if target_status = 'Ready for review' then raise exception 'Approval has already been requested.'; end if;

  update public.projects
  set status = 'Ready for review', updated_at = now()
  where id = target_project_id;

  insert into public.project_messages (project_id, project_title, sender_id, sender_name, sender_email, sender_role, message_type, body)
  values (
    target_project_id, target_title, (select auth.uid()), sender_name, sender_email, 'freelancer', 'approval_request',
    coalesce(nullif(trim(note), ''), 'The freelancer has submitted the brief for your approval.')
  );
end;
$$;

create or replace function public.respond_to_project_approval(target_project_id text, decision text, note text default '')
returns void
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
declare
  target_title text;
  sender_email text := coalesce((select auth.jwt() ->> 'email'), '');
  sender_name text := coalesce(nullif((select auth.jwt() -> 'user_metadata' ->> 'name'), ''), sender_email);
  response_body text;
begin
  if (select auth.uid()) is null
    or coalesce((select auth.jwt() -> 'user_metadata' ->> 'role'), 'freelancer') <> 'client'
    or decision not in ('approved', 'changes_requested')
    or not public.is_project_client(target_project_id) then
    raise exception 'You do not have access to respond to this approval.';
  end if;

  select p.title into target_title
  from public.projects p
  where p.id = target_project_id and p.status = 'Ready for review';
  if target_title is null then raise exception 'This brief is no longer awaiting approval.'; end if;

  if decision = 'approved' then
    update public.projects set status = 'Approved', completion = 100, updated_at = now()
    where id = target_project_id;
    insert into public.approvals (id, project_id, approved_by, approved_at)
    values (gen_random_uuid()::text, target_project_id, (select auth.uid()), now());
    response_body := 'The client approved the brief.';
  else
    update public.projects set status = 'Awaiting clarification', updated_at = now()
    where id = target_project_id;
    response_body := 'The client requested changes.';
  end if;

  if nullif(trim(note), '') is not null then
    response_body := response_body || E'\n\n' || trim(note);
  end if;

  insert into public.project_messages (project_id, project_title, sender_id, sender_name, sender_email, sender_role, message_type, body)
  values (target_project_id, target_title, (select auth.uid()), sender_name, sender_email, 'client', 'approval_response', response_body);
end;
$$;

revoke all on function public.request_project_approval(text, text) from public;
revoke all on function public.respond_to_project_approval(text, text, text) from public;
grant execute on function public.request_project_approval(text, text) to authenticated;
grant execute on function public.respond_to_project_approval(text, text, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'project_messages'
     ) then
    execute 'alter publication supabase_realtime add table public.project_messages';
  end if;
end;
$$;
