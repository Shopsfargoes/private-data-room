create function public.can_download(p_doc uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with recursive chain as (
    select f.id, f.parent_id, f.data_room_id from public.documents d
      join public.folders f on f.id = d.folder_id where d.id = p_doc
    union
    select f.id, f.parent_id, f.data_room_id from public.folders f
      join chain c on f.id = c.parent_id
  )
  select exists (select 1 from chain c
    join public.folder_permissions p on p.folder_id = c.id
      and p.user_id = auth.uid() and p.can_download
    join public.data_room_members m on m.data_room_id = c.data_room_id
      and m.user_id = p.user_id and m.can_view and m.can_download
      and m.revoked_at is null and (m.expires_at is null or m.expires_at > now()))
$$;

create function public.add_version(p_doc uuid, p_version uuid, p_path text,
  p_name text, p_mime text, p_size bigint)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.documents where id = p_doc for update;
  insert into public.document_versions (id, document_id, version_number, storage_path,
      original_filename, mime_type, size_bytes, uploaded_by)
    select p_version, p_doc, coalesce(max(version_number), 0) + 1, p_path,
      p_name, p_mime, p_size, auth.uid()
    from public.document_versions where document_id = p_doc;
  update public.documents set current_version_id = p_version where id = p_doc;
end $$;

revoke all on function public.can_download, public.add_version from public, anon;
grant execute on function public.can_download, public.add_version to authenticated;