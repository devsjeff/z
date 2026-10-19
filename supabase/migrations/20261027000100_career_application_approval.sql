-- Approving an applicant creates the corresponding staff login and is recorded
-- against the application. Approval is manager/founder only and cannot be
-- performed through the ordinary status-edit RPC.
alter table public.career_applications
  drop constraint if exists career_applications_status_check;
alter table public.career_applications
  add constraint career_applications_status_check
  check (status in ('new', 'reviewing', 'shortlisted', 'contacted', 'declined', 'approved'));
alter table public.career_applications
  add column if not exists approved_user_id uuid references public.profiles(id) on delete set null,
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by uuid references public.profiles(id) on delete set null;

create or replace function public.manage_career_application(
  p_id uuid, p_status text, p_is_important boolean, p_internal_note text, p_delete boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  if p_delete then
    delete from public.career_applications where id = p_id and approved_user_id is null;
    if not found then raise exception 'Application not found or already approved.' using errcode = 'P0002'; end if;
    perform private.audit('career_application.deleted', 'career_application', p_id, '{}'::jsonb);
    return;
  end if;
  if p_status not in ('new', 'reviewing', 'shortlisted', 'contacted', 'declined') then raise exception 'Choose a valid application status.'; end if;
  update public.career_applications set status = p_status, is_important = coalesce(p_is_important, false),
    internal_note = left(coalesce(p_internal_note, ''), 2000)
  where id = p_id and approved_user_id is null;
  if not found then raise exception 'Application not found or already approved.' using errcode = 'P0002'; end if;
  perform private.audit('career_application.updated', 'career_application', p_id,
    jsonb_build_object('status', p_status, 'is_important', p_is_important));
end;
$$;

create or replace function public.approve_career_application(p_id uuid, p_user_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_application public.career_applications;
  v_profile public.profiles;
  v_role public.app_role;
  v_actor uuid := auth.uid();
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  select * into v_application from public.career_applications where id = p_id for update;
  if v_application.id is null then raise exception 'Application not found.' using errcode = 'P0002'; end if;
  if v_application.approved_user_id is not null or v_application.status = 'approved' then
    raise exception 'This application has already been approved.';
  end if;
  v_role := case v_application.role
    when 'web_developer' then 'developer'::public.app_role
    when 'business_development_associate' then 'sales'::public.app_role
    else null end;
  if v_role is null then raise exception 'This application does not have a valid staff role.'; end if;
  select * into v_profile from public.profiles where id = p_user_id;
  if v_profile.id is null or lower(v_profile.email) <> lower(v_application.email)
     or v_profile.role <> v_role or not v_profile.is_active then
    raise exception 'The invited account does not match this application.';
  end if;
  update public.career_applications set status = 'approved', approved_user_id = p_user_id,
    approved_at = now(), approved_by = v_actor where id = p_id;
  perform private.audit('career_application.approved', 'career_application', p_id,
    jsonb_build_object('user_id', p_user_id, 'role', v_role));
end;
$$;
revoke all on function public.approve_career_application(uuid, uuid) from public, anon;
grant execute on function public.approve_career_application(uuid, uuid) to authenticated;
notify pgrst, 'reload schema';
