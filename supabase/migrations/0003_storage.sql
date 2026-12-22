insert into storage.buckets (id, name, public) values ('documents', 'documents', false);

create policy admin_read_documents on storage.objects for select to authenticated
  using (bucket_id = 'documents' and private.is_admin());
create policy admin_upload_documents on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and private.is_admin());