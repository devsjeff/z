-- Let a sales owner share an already approved customer payment link.
-- Prices, amounts, approval and provider events remain manager/founder/backend controlled.
-- Developers continue to receive status only; this RPC never returns amounts or provider identifiers.

create or replace function public.get_project_payment_summaries(p_project_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_role(array['sales', 'developer']::public.app_role[]);
  if not private.can_access_project(p_project_id) then
    raise exception 'Project not found.' using errcode = 'P0002';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id,
      'reference', p.reference,
      'kind', p.kind,
      'status', p.status,
      'payment_link_url', case
        when private.current_app_role() = 'sales'
          and p.status in ('created', 'failed', 'authorized', 'partially_paid')
          and (p.link_expires_at is null or p.link_expires_at > now())
          then p.payment_link_url
        else null
      end
    ) order by p.created_at), '[]'::jsonb)
    from public.payments p where p.project_id = p_project_id
  );
end;
$$;

revoke all on function public.get_project_payment_summaries(uuid) from public, anon;
grant execute on function public.get_project_payment_summaries(uuid) to authenticated;
