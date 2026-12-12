-- Keep project and share access checks out of each other's RLS policies.
-- These SECURITY DEFINER helpers run with the migration owner's privileges and
-- inspect only the rows needed to answer each access question.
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
  );
$$;

create or replace function public.is_project_shared_with_current_freelancer(target_project_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
set row_security = off
as $$
  select exists (
    select 1
    from public.project_shares s
    where s.project_id = target_project_id
      and lower(s.freelancer_email) = lower((select auth.jwt() ->> 'email'))
      and coalesce((select auth.jwt() -> 'user_metadata' ->> 'role'), 'freelancer') = 'freelancer'
  );
$$;

grant execute on function public.is_project_owner(text) to authenticated;
grant execute on function public.is_project_shared_with_current_freelancer(text) to authenticated;

drop policy if exists "Users can manage their own projects" on public.projects;
drop policy if exists "Freelancers can read shared projects" on public.projects;
create policy "Owners can manage their own projects"
  on public.projects for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy "Freelancers can read shared projects"
  on public.projects for select to authenticated
  using (public.is_project_shared_with_current_freelancer(id));

drop policy if exists "Clients can share their own projects" on public.project_shares;
drop policy if exists "Project owners can read shares" on public.project_shares;
create policy "Clients can share their own projects"
  on public.project_shares for insert to authenticated
  with check (
    public.is_project_owner(project_id)
    and coalesce((select auth.jwt() -> 'user_metadata' ->> 'role'), 'freelancer') = 'client'
  );
create policy "Project owners and invited freelancers can read shares"
  on public.project_shares for select to authenticated
  using (
    public.is_project_owner(project_id)
    or (
      lower(freelancer_email) = lower((select auth.jwt() ->> 'email'))
      and coalesce((select auth.jwt() -> 'user_metadata' ->> 'role'), 'freelancer') = 'freelancer'
    )
  );

drop policy if exists "Users can manage requirements in their projects" on public.requirements;
drop policy if exists "Freelancers can read shared project requirements" on public.requirements;
create policy "Owners can manage requirements in their projects"
  on public.requirements for all to authenticated
  using (public.is_project_owner(project_id))
  with check (public.is_project_owner(project_id));
create policy "Freelancers can read shared project requirements"
  on public.requirements for select to authenticated
  using (public.is_project_shared_with_current_freelancer(project_id));

drop policy if exists "Users can manage approvals in their projects" on public.approvals;
create policy "Owners can manage approvals in their projects"
  on public.approvals for all to authenticated
  using (
    approved_by = (select auth.uid())
    and public.is_project_owner(project_id)
  )
  with check (
    approved_by = (select auth.uid())
    and public.is_project_owner(project_id)
  );
