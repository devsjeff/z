-- Dashboards: one plain-language payment stage per project, for every staff
-- role that can see the project. Read-only; no amounts, links or provider ids
-- (sales and developers still cannot read the payments table itself).
--
-- Stages:
--   under_review       a refund or dispute is open
--   awaiting_approval  a payment request is waiting for the founder
--   link_sent          an approved link is with the customer, not yet paid
--   fully_paid         the agreed total is paid (new payment plan)
--   paid               legacy project with a confirmed payment and nothing open
--   booking_paid       the booking (advance) is paid; the balance comes later
--   part_paid          something was paid, but less than the booking
--   not_requested      a price is agreed but no payment has been requested
--   no_total           no agreed price yet (new payment plan)

create or replace function private.project_payment_stage(p_project_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_plan smallint;
  v_total bigint;
  v_paid bigint;
begin
  select payment_plan_version into v_plan from public.projects where id = p_project_id;
  if exists (select 1 from public.payments where project_id = p_project_id and status in ('refund_pending', 'disputed')) then
    return 'under_review';
  end if;
  if exists (select 1 from public.payments where project_id = p_project_id and status = 'awaiting_approval') then
    return 'awaiting_approval';
  end if;
  if exists (select 1 from public.payments where project_id = p_project_id
             and status in ('approved', 'created', 'authorized', 'partially_paid', 'failed')) then
    return 'link_sent';
  end if;

  v_paid := private.project_paid_total(p_project_id);
  if coalesce(v_plan, 1) = 0 then
    return case when v_paid > 0 then 'paid' else 'not_requested' end;
  end if;
  v_total := private.project_agreed_total(p_project_id);
  if v_total is null or v_total <= 0 then
    return case when v_paid > 0 then 'part_paid' else 'no_total' end;
  end if;
  if v_paid >= v_total then
    return 'fully_paid';
  end if;
  if v_paid > 0 then
    return case when v_paid >= private.project_booking_amount(p_project_id, v_total) then 'booking_paid' else 'part_paid' end;
  end if;
  return 'not_requested';
end;
$$;

-- { "<project id>": "<stage>" } for the projects the caller can see.
create or replace function public.get_project_payment_stages(p_project_ids uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_role(array['founder', 'manager', 'sales', 'developer']::public.app_role[]);
  if cardinality(coalesce(p_project_ids, '{}')) > 200 then
    raise exception 'Ask for at most 200 projects at a time.';
  end if;
  return (
    select coalesce(jsonb_object_agg(p.id, private.project_payment_stage(p.id)), '{}'::jsonb)
    from public.projects p
    where p.id = any (coalesce(p_project_ids, '{}')) and private.can_access_project(p.id)
  );
end;
$$;

revoke all on function private.project_payment_stage(uuid) from public, anon, authenticated;
revoke all on function public.get_project_payment_stages(uuid[]) from public, anon;
grant execute on function public.get_project_payment_stages(uuid[]) to authenticated;
grant execute on function private.project_payment_stage(uuid), public.get_project_payment_stages(uuid[]) to service_role;
