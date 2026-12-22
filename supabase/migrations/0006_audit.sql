create function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r jsonb; room uuid;
begin
  if tg_op = 'DELETE' then r := to_jsonb(old); else r := to_jsonb(new); end if;
  room := (r->>'data_room_id')::uuid;
  if tg_table_name = 'folder_permissions' then
    select data_room_id into room from public.folders where id = (r->>'folder_id')::uuid;
  elsif tg_table_name = 'document_versions' then
    select data_room_id into room from public.documents where id = (r->>'document_id')::uuid;
  end if;
  insert into public.audit_logs
    (actor_user_id, data_room_id, action, resource_type, resource_id, metadata)
  values (auth.uid(), room, tg_table_name || '.' || lower(tg_op), tg_table_name,
    coalesce(r->>'id', r->>'folder_id')::uuid,
    jsonb_strip_nulls(jsonb_build_object('name', r->'name', 'file', r->'display_name',
      'parent', r->'parent_id', 'user', r->'user_id', 'download', r->'can_download',
      'expires', r->'expires_at', 'revoked', r->'revoked_at',
      'archived', r->'deleted_at', 'version', r->'version_number')));
  return null;
end $$;

create trigger audit after insert or update on public.folders for each row execute function private.audit();
create trigger audit after insert or update on public.documents for each row execute function private.audit();
create trigger audit after insert on public.document_versions for each row execute function private.audit();
create trigger audit after insert or update on public.data_room_members for each row execute function private.audit();
create trigger audit after insert or update or delete on public.folder_permissions for each row execute function private.audit();
create trigger audit after insert on public.profiles for each row execute function private.audit();

create function private.audit_login() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs (actor_user_id, action) values (new.id, 'login');
  return new;
end $$;
create trigger audit_login after update of last_sign_in_at on auth.users
  for each row when (old.last_sign_in_at is distinct from new.last_sign_in_at)
  execute function private.audit_login();