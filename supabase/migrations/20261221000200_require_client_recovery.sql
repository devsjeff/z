-- Deny role-based access for legacy phone-password sessions until email recovery.
-- Clients can still read their own profile for the password setup flow.
create or replace function private.current_app_role()
returns public.app_role language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.is_active
    and (nullif(current_setting('request.jwt.claims',true),'')::jsonb
      #>> '{app_metadata,must_change_password}') is distinct from 'true';
$$;
