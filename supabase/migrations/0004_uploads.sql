update storage.buckets set file_size_limit = 52428800 where id = 'documents';

create function public.add_document(p_doc uuid, p_version uuid, p_folder uuid,
  p_name text, p_path text, p_mime text, p_size bigint)
returns void language plpgsql security invoker set search_path = '' as $$
declare room uuid; final_name text := p_name; n int := 1;
begin
  select data_room_id into room from public.folders
    where id = p_folder and deleted_at is null;
  if room is null then raise exception 'Folder not found'; end if;
  perform pg_advisory_xact_lock(hashtext(p_folder::text));
  while exists (select 1 from public.documents where folder_id = p_folder
      and display_name = final_name and deleted_at is null) loop
    n := n + 1;
    final_name := regexp_replace(p_name, '(\.[^.]*)?$', ' (' || n || ')\1');
  end loop;
  insert into public.documents (id, data_room_id, folder_id, display_name)
    values (p_doc, room, p_folder, final_name);
  insert into public.document_versions (id, document_id, version_number, storage_path,
      original_filename, mime_type, size_bytes, uploaded_by)
    values (p_version, p_doc, 1, p_path, p_name, p_mime, p_size, auth.uid());
  update public.documents set current_version_id = p_version where id = p_doc;
end $$;

revoke all on function public.add_document from public, anon;
grant execute on function public.add_document to authenticated;