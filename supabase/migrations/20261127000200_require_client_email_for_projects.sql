-- A submitted project needs a working client email for portal access, payment
-- updates and password recovery. Incomplete drafts may still be saved.
create or replace function public.submit_project(p_project_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_client public.clients;
  v_pages integer;
begin
  perform private.require_role(array['sales', 'manager', 'founder']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  if private.actor_for(v_project) not in ('sales_owner', 'manager', 'founder') then
    raise exception 'You do not have permission to do that.' using errcode = '42501';
  end if;
  if v_project.status <> 'draft' then
    raise exception 'This project has already been submitted.';
  end if;

  select * into v_client from public.clients where id = v_project.client_id;
  if trim(v_client.contact_name) = '' then
    raise exception 'Add the contact person''s name before submitting.';
  end if;
  if trim(v_client.phone) = '' then
    raise exception 'Add the client''s phone number before submitting.';
  end if;
  if trim(coalesce(v_client.email, '')) !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid client email before submitting. The client needs it for a secure account and project updates.';
  end if;
  if v_project.design_mode is null then
    raise exception 'Choose a design template or "Custom design" before submitting.';
  end if;
  select count(*) into v_pages from public.project_pages where project_id = p_project_id;
  if v_pages = 0 then
    raise exception 'Select at least one website page before submitting.';
  end if;
  if v_project.deadline is null then
    raise exception 'Choose a requested deadline before submitting.';
  end if;
  if v_project.deadline < current_date then
    raise exception 'The requested deadline is in the past. Choose a new date.';
  end if;
  if not v_project.confirmed then
    raise exception 'Please confirm that you have checked the required details.';
  end if;

  update public.projects
    set original_submission = coalesce(original_submission, private.project_snapshot(p_project_id))
    where id = p_project_id;
  perform private.apply_status(p_project_id, 'draft', 'submitted', null);

  perform private.notify_roles(array['manager', 'founder']::public.app_role[],
    'New project submitted', v_project.title || ' (' || v_project.reference || ') is ready for review.',
    '/projects/' || p_project_id);
  perform private.audit('project.submitted', 'project', p_project_id,
    jsonb_build_object('reference', v_project.reference, 'design_mode', v_project.design_mode, 'template_id', v_project.template_id));
end;
$$;
