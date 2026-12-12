alter table public.project_shares
  add column if not exists client_email text,
  add column if not exists client_phone text;

-- A client can create and share a request, then no longer read the brief row.
-- Shared freelancers retain access to the request and can analyze/update it.
create or replace function public.is_project_owner(target_project_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
set row_security = off
as $$
  select exists (
    select 1
    from public.projects p
    where p.id = target_project_id
      and p.owner_id = (select auth.uid())
      and (
        coalesce((select auth.jwt() -> 'user_metadata' ->> 'role'), 'freelancer') <> 'client'
        or not exists (
          select 1 from public.project_shares s where s.project_id = p.id
        )
      )
  );
$$;

create or replace function public.is_project_client(target_project_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
set row_security = off
as $$
  select exists (
    select 1
    from public.projects p
    join public.project_shares s on s.project_id = p.id
    where p.id = target_project_id
      and p.owner_id = (select auth.uid())
      and coalesce((select auth.jwt() -> 'user_metadata' ->> 'role'), 'freelancer') = 'client'
  );
$$;

grant execute on function public.is_project_owner(text) to authenticated;
grant execute on function public.is_project_client(text) to authenticated;

drop policy if exists "Owners can manage their own projects" on public.projects;
drop policy if exists "Freelancers can read shared projects" on public.projects;
drop policy if exists "Freelancers can update shared projects" on public.projects;
create policy "Owners can manage their own projects"
  on public.projects for all to authenticated
  using (public.is_project_owner(id))
  with check (owner_id = (select auth.uid()));
create policy "Freelancers can read shared projects"
  on public.projects for select to authenticated
  using (public.is_project_shared_with_current_freelancer(id));
create policy "Freelancers can update shared projects"
  on public.projects for update to authenticated
  using (public.is_project_shared_with_current_freelancer(id))
  with check (public.is_project_shared_with_current_freelancer(id));

drop policy if exists "Owners can manage requirements in their projects" on public.requirements;
drop policy if exists "Freelancers can read shared project requirements" on public.requirements;
drop policy if exists "Freelancers can manage shared project requirements" on public.requirements;
create policy "Owners can manage requirements in their projects"
  on public.requirements for all to authenticated
  using (public.is_project_owner(project_id))
  with check (public.is_project_owner(project_id));
create policy "Freelancers can manage shared project requirements"
  on public.requirements for all to authenticated
  using (public.is_project_shared_with_current_freelancer(project_id))
  with check (public.is_project_shared_with_current_freelancer(project_id));

create table if not exists public.project_messages (
  id uuid primary key default gen_random_uuid(),
  project_id text not null references public.projects(id) on delete cascade,
  project_title text not null,
  sender_id uuid not null references auth.users(id) on delete cascade,
  sender_name text not null,
  sender_email text not null,
  sender_role text not null check (sender_role in ('client', 'freelancer')),
  body text not null check (length(body) between 1 and 10000),
  created_at timestamptz not null default now()
);

alter table public.project_messages enable row level security;
drop policy if exists "Project participants can read messages" on public.project_messages;
drop policy if exists "Project participants can send messages" on public.project_messages;
create policy "Project participants can read messages"
  on public.project_messages for select to authenticated
  using (
    public.is_project_client(project_id)
    or public.is_project_shared_with_current_freelancer(project_id)
  );
create policy "Project participants can send messages"
  on public.project_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and (
      (sender_role = 'client' and public.is_project_client(project_id))
      or (sender_role = 'freelancer' and public.is_project_shared_with_current_freelancer(project_id))
    )
  );

grant select, insert on public.project_messages to authenticated;
