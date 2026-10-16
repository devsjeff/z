-- Private bucket for client logos, photos and reference files.
-- * public = false: there are no public URLs; downloads need a short-lived signed URL.
-- * Size and MIME limits are enforced by Supabase Storage itself.
-- * Signed-in staff may READ objects only for projects they can access.
-- * There is deliberately NO insert/update/delete policy for users: uploads use
--   one-time signed upload URLs issued by the server after an authorisation
--   check, and removals go through the server with the service role.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'project-assets', 'project-assets', false, 10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "project assets readable by project members"
  on storage.objects for select to authenticated
  using (bucket_id = 'project-assets' and private.can_access_asset_path(name));
