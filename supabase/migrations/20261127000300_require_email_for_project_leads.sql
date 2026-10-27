create or replace function private.require_lead_email_for_project()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.source in ('direct', 'agent_link')
     and new.request_type = 'project'
     and (nullif(trim(coalesce(new.email, '')), '') is null
       or new.email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'A valid client email is required for project requests.';
  end if;
  return new;
end;
$$;

revoke all on function private.require_lead_email_for_project() from public, anon, authenticated;

create trigger leads_require_project_email
  before insert or update of email, request_type on public.leads
  for each row execute function private.require_lead_email_for_project();
