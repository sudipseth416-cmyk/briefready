-- Run this once in the Supabase SQL Editor, after migrations 001-004.
-- Safe to run again.

alter table public.projects
  add column if not exists deliverables_done jsonb not null default '[]'::jsonb;

alter table public.project_messages
  add column if not exists draft jsonb;
alter table public.project_messages
  drop constraint if exists project_messages_message_type_check;
alter table public.project_messages
  add constraint project_messages_message_type_check
  check (message_type in ('message', 'draft', 'approval_request', 'approval_response'));

-- Users can only insert plain messages directly. Drafts and approvals go
-- through the functions below, so nobody can fake them.
drop policy if exists "Project participants can send messages" on public.project_messages;
create policy "Project participants can send messages"
  on public.project_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and message_type = 'message'
    and draft is null
    and (
      (sender_role = 'client' and public.is_project_client(project_id))
      or (sender_role = 'freelancer' and public.is_project_shared_with_current_freelancer(project_id))
    )
  );

-- Clients can see the projects they sent (status and their own request).
-- They see the freelancer's work only through the drafts sent to them.
drop policy if exists "Clients can read their shared projects" on public.projects;
create policy "Clients can read their shared projects"
  on public.projects for select to authenticated
  using (public.is_project_client(id));
drop policy if exists "Clients can read their shares" on public.project_shares;
create policy "Clients can read their shares"
  on public.project_shares for select to authenticated
  using (public.is_project_client(project_id));

create or replace function public.is_project_shared(target_project_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
set row_security = off
as $$
  select exists (select 1 from public.project_shares s where s.project_id = target_project_id);
$$;
grant execute on function public.is_project_shared(text) to authenticated;

-- Lock a shared brief while the client is reviewing it and after approval.
-- "current_user = authenticated" means a direct edit from the website or API.
-- The approval functions run as their owner, so they are still allowed.
create or replace function public.guard_project_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if new.owner_id <> old.owner_id or new.id <> old.id then
    raise exception 'The project owner cannot be changed.';
  end if;
  if public.is_project_shared(old.id) then
    if old.status in ('Ready for review', 'Approved')
      and (to_jsonb(new) - 'deliverables_done' - 'updated_at') <> (to_jsonb(old) - 'deliverables_done' - 'updated_at') then
      raise exception 'This brief is locked: it is waiting for the client or already approved.';
    end if;
    if new.status <> old.status and new.status in ('Ready for review', 'Approved') then
      raise exception 'Only the approval request and the client can set this status.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists guard_project_changes on public.projects;
create trigger guard_project_changes
  before update on public.projects
  for each row execute function public.guard_project_changes();

create or replace function public.guard_requirement_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target text := case when tg_op = 'DELETE' then old.project_id else new.project_id end;
begin
  if current_user = 'authenticated'
    and public.is_project_shared(target)
    and exists (select 1 from public.projects p where p.id = target and p.status in ('Ready for review', 'Approved')) then
    raise exception 'This brief is locked: it is waiting for the client or already approved.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
drop trigger if exists guard_requirement_changes on public.requirements;
create trigger guard_requirement_changes
  before insert or update or delete on public.requirements
  for each row execute function public.guard_requirement_changes();

-- Save a project and its requirements together: all or nothing.
-- SECURITY INVOKER, so the normal access rules still apply.
create or replace function public.save_project(project jsonb, items jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target text := project ->> 'id';
begin
  update public.projects p set
    title = project ->> 'title',
    client = project ->> 'client',
    type = project ->> 'type',
    status = project ->> 'status',
    updated_at = now(),
    completion = (project ->> 'completion')::integer,
    color = project ->> 'color',
    original_request = project ->> 'original_request',
    questions = project -> 'questions',
    deliverables = project -> 'deliverables'
  where p.id = target;
  if not found then raise exception 'Project not found or you do not have access to it.'; end if;

  delete from public.requirements r where r.project_id = target;
  insert into public.requirements (id, project_id, text, classification, source_quote, detail, approved)
  select x.id, target, x.text, x.classification, x.source_quote, x.detail, x.approved
  from jsonb_to_recordset(items) as x(id text, text text, classification text, source_quote text, detail text, approved boolean);
end;
$$;
revoke all on function public.save_project(jsonb, jsonb) from public;
grant execute on function public.save_project(jsonb, jsonb) to authenticated;

-- The copy of a brief that the client sees. Built from the database, not the browser.
create or replace function public.build_project_draft(target_project_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
set row_security = off
as $$
  select jsonb_build_object(
    'title', p.title,
    'requirements', coalesce((
      select jsonb_agg(jsonb_build_object('text', r.text, 'classification', r.classification, 'detail', r.detail) order by r.classification, r.text)
      from public.requirements r where r.project_id = p.id), '[]'::jsonb),
    'questions', p.questions,
    'deliverables', p.deliverables
  )
  from public.projects p where p.id = target_project_id;
$$;
revoke all on function public.build_project_draft(text) from public;

create or replace function public.share_project_draft(target_project_id text)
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
  if (select auth.uid()) is null or not public.is_project_shared_with_current_freelancer(target_project_id) then
    raise exception 'You do not have access to send this draft.';
  end if;
  select p.title, p.status into target_title, target_status from public.projects p where p.id = target_project_id;
  if target_status in ('Ready for review', 'Approved') then
    raise exception 'This brief is locked: it is waiting for the client or already approved.';
  end if;
  insert into public.project_messages (project_id, project_title, sender_id, sender_name, sender_email, sender_role, message_type, body, draft)
  values (target_project_id, target_title, (select auth.uid()), sender_name, sender_email, 'freelancer', 'draft',
    'I sent you a draft of the brief. Open My requests to read it.', public.build_project_draft(target_project_id));
end;
$$;
revoke all on function public.share_project_draft(text) from public;
grant execute on function public.share_project_draft(text) to authenticated;

-- Same as before, but the request now carries the exact brief being approved.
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
  from public.projects p where p.id = target_project_id for update;
  if target_title is null then raise exception 'Project not found.'; end if;
  if target_status = 'Approved' then raise exception 'This brief is already approved.'; end if;
  if target_status = 'Ready for review' then raise exception 'Approval has already been requested.'; end if;

  update public.projects
  set status = 'Ready for review', updated_at = now()
  where id = target_project_id;

  insert into public.project_messages (project_id, project_title, sender_id, sender_name, sender_email, sender_role, message_type, body, draft)
  values (
    target_project_id, target_title, (select auth.uid()), sender_name, sender_email, 'freelancer', 'approval_request',
    coalesce(nullif(trim(note), ''), 'The freelancer has submitted the brief for your approval.'),
    public.build_project_draft(target_project_id)
  );
end;
$$;
