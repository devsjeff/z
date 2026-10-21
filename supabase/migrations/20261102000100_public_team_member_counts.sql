-- Let the public homepage show current active team counts without exposing
-- staff rows or contact details to anonymous visitors.
create or replace function public.get_public_team_counts()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'sales', count(*) filter (where p.role = 'sales'::public.app_role),
    'developers', count(*) filter (where p.role = 'developer'::public.app_role),
    'managers', count(*) filter (where p.role = 'manager'::public.app_role),
    'lead', count(*) filter (where p.role = 'founder'::public.app_role),
    'total', count(*)
  )
  from public.profiles p
  where p.is_active
    and p.role in ('founder'::public.app_role, 'manager'::public.app_role, 'sales'::public.app_role, 'developer'::public.app_role);
$$;

revoke all on function public.get_public_team_counts() from public, anon, authenticated, service_role;
grant execute on function public.get_public_team_counts() to anon, authenticated;

notify pgrst, 'reload schema';
