create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  account_type text not null default 'freelancer'
    check (account_type in ('freelancer', 'client')),
  created_at timestamptz not null default now()
);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, account_type)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, ''), '@', 1)),
    case
      when new.raw_user_meta_data ->> 'role' = 'client' then 'client'
      else 'freelancer'
    end
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

create table if not exists public.projects (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  client text not null,
  type text not null,
  status text not null default 'Draft'
    check (status in ('Draft', 'Awaiting clarification', 'Ready for review', 'Approved')),
  updated_at timestamptz not null default now(),
  completion integer not null default 0 check (completion between 0 and 100),
  color text not null,
  original_request text not null,
  questions jsonb not null default '[]'::jsonb,
  deliverables jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.requirements (
  id text primary key,
  project_id text not null references public.projects(id) on delete cascade,
  text text not null,
  classification text not null
    check (classification in ('Confirmed', 'Ambiguous', 'Missing', 'Suggested')),
  source_quote text,
  detail text not null,
  approved boolean not null default false
);

create table if not exists public.approvals (
  id text primary key,
  project_id text not null references public.projects(id) on delete cascade,
  approved_by uuid not null references auth.users(id),
  approved_at timestamptz not null default now()
);

create table if not exists public.project_shares (
  project_id text primary key references public.projects(id) on delete cascade,
  freelancer_email text not null,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.requirements enable row level security;
alter table public.approvals enable row level security;
alter table public.project_shares enable row level security;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "Users can manage their own projects" on public.projects;
create policy "Users can manage their own projects"
  on public.projects for all to authenticated
  using (
    owner_id = (select auth.uid())
    or exists (select 1 from public.project_shares s where s.project_id = id)
  )
  with check (owner_id = (select auth.uid()));

drop policy if exists "Clients can share their own projects" on public.project_shares;
create policy "Clients can share their own projects"
  on public.project_shares for insert to authenticated
  with check (
    exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = (select auth.uid())
    )
    and coalesce((select auth.jwt() -> 'user_metadata' ->> 'role'), 'freelancer') = 'client'
  );

drop policy if exists "Project owners can read shares" on public.project_shares;
create policy "Project owners can read shares"
  on public.project_shares for select to authenticated
  using (
    exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid()))
    or (
      lower(freelancer_email) = lower((select auth.jwt() ->> 'email'))
      and coalesce((select auth.jwt() -> 'user_metadata' ->> 'role'), 'freelancer') = 'freelancer'
    )
  );

drop policy if exists "Users can manage requirements in their projects" on public.requirements;
create policy "Users can manage requirements in their projects"
  on public.requirements for all to authenticated
  using (
    exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Freelancers can read shared project requirements" on public.requirements;
create policy "Freelancers can read shared project requirements"
  on public.requirements for select to authenticated
  using (
    exists (
      select 1 from public.projects p
      join public.project_shares s on s.project_id = p.id
      where p.id = project_id
        and lower(s.freelancer_email) = lower((select auth.jwt() ->> 'email'))
        and coalesce((select auth.jwt() -> 'user_metadata' ->> 'role'), 'freelancer') = 'freelancer'
    )
  );

drop policy if exists "Users can manage approvals in their projects" on public.approvals;
create policy "Users can manage approvals in their projects"
  on public.approvals for all to authenticated
  using (
    approved_by = (select auth.uid())
    and exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = (select auth.uid())
    )
  )
  with check (
    approved_by = (select auth.uid())
    and exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = (select auth.uid())
    )
  );

grant select on public.profiles to authenticated;
grant select, insert, update, delete
  on public.projects, public.requirements, public.approvals
  to authenticated;
grant select, insert on public.project_shares to authenticated;
