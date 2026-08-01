-- Public, immutable application releases. Uploads remain service-role only.
insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'app-releases',
  'app-releases',
  true,
  52428800,
  array['application/vnd.android.package-archive']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy app_releases_public_download
on storage.objects
for select
to anon, authenticated
using (bucket_id = 'app-releases');
