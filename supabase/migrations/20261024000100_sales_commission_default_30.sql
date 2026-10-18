-- The advertised Business Development Associate offer is 30% of collected
-- payments. Update only the untouched original default; preserve any rate a
-- founder has explicitly configured.
update public.app_settings
set value = '30'::jsonb, updated_at = now()
where key = 'agent_commission_percent'
  and value = '10'::jsonb
  and updated_by is null;
