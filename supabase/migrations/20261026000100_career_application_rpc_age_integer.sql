-- PostgREST receives applicant age as a JSON integer. Use an integer RPC
-- argument so the generated function signature matches the public form input.
drop function if exists public.submit_career_application(
  text, text, text, text, text, text, smallint, text, text, text, boolean, text
);

create function public.submit_career_application(
  p_role text, p_full_name text, p_email text, p_phone text, p_city text,
  p_education text, p_age integer, p_gender text, p_experience text,
  p_resume_url text, p_consent boolean, p_ip_hash text
) returns text
language plpgsql security definer set search_path = '' as $$
declare v_reference text;
begin
  if p_consent is distinct from true then raise exception 'Please agree to the privacy notice.'; end if;
  if p_role not in ('web_developer', 'business_development_associate') then raise exception 'Choose a listed role.'; end if;
  if p_age is not null and p_age not between 18 and 100 then raise exception 'Age must be between 18 and 100.'; end if;
  if exists (select 1 from public.career_applications where lower(email) = lower(trim(p_email)) and created_at > now() - interval '15 minutes') then
    raise exception 'An application from this email was just received. Please wait before submitting again.';
  end if;
  if p_ip_hash is not null and (select count(*) from public.career_applications where ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many applications from this connection. Please try again later.';
  end if;
  insert into public.career_applications (role, full_name, email, phone, city, education, age, gender, experience, resume_url, consent, ip_hash)
  values (p_role, trim(p_full_name), lower(trim(p_email)), trim(p_phone), trim(p_city), trim(p_education), p_age,
    trim(coalesce(p_gender, '')), trim(coalesce(p_experience, '')), trim(coalesce(p_resume_url, '')), true, p_ip_hash)
  returning reference into v_reference;
  return v_reference;
end;
$$;
revoke all on function public.submit_career_application(text,text,text,text,text,text,integer,text,text,text,boolean,text) from public, anon, authenticated;
grant execute on function public.submit_career_application(text,text,text,text,text,text,integer,text,text,text,boolean,text) to service_role;

-- Refresh PostgREST's function cache after the signature replacement.
notify pgrst, 'reload schema';
