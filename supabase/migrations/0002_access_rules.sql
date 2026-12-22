create schema private;
grant usage on schema private to authenticated;

create function private.new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.new_user();

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
    where id = auth.uid() and role = 'admin')
$$;

create function private.is_member(room uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.data_room_members
    where data_room_id = room and user_id = auth.uid() and can_view
      and revoked_at is null and (expires_at is null or expires_at > now()))
$$;

create function private.can_view_folder(fid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with recursive chain as (
    select id, parent_id, data_room_id, deleted_at from public.folders where id = fid
    union
    select f.id, f.parent_id, f.data_room_id, f.deleted_at
    from public.folders f join chain c on f.id = c.parent_id
  )
  select exists (select 1 from chain c join public.folder_permissions p
      on p.folder_id = c.id where p.user_id = auth.uid()
      and private.is_member(c.data_room_id))
    and not exists (select 1 from chain where deleted_at is not null)
$$;

create function private.stop_folder_cycles() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.data_room_id::text));
  if exists (
    with recursive up as (
      select id, parent_id from public.folders where id = new.parent_id
      union
      select f.id, f.parent_id from public.folders f join up on f.id = up.parent_id
    )
    select 1 from up where id = new.id
  ) or new.parent_id = new.id then
    raise exception 'A folder cannot be moved inside itself';
  end if;
  return new;
end $$;
create trigger folders_no_cycles before insert or update of parent_id on public.folders
  for each row execute function private.stop_folder_cycles();

revoke all on all functions in schema private from public;
grant execute on function private.is_admin(), private.is_member(uuid),
  private.can_view_folder(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.data_rooms enable row level security;
alter table public.data_room_members enable row level security;
alter table public.folders enable row level security;
alter table public.folder_permissions enable row level security;
alter table public.documents enable row level security;
alter table public.document_versions enable row level security;
alter table public.audit_logs enable row level security;

revoke all on public.profiles, public.data_rooms, public.data_room_members,
  public.folders, public.folder_permissions, public.documents,
  public.document_versions, public.audit_logs from anon, authenticated;

grant select on public.profiles, public.audit_logs to authenticated;
grant select, insert, update on public.data_rooms, public.data_room_members,
  public.folders, public.documents to authenticated;
grant select, insert, update, delete on public.folder_permissions to authenticated;
grant select, insert on public.document_versions to authenticated;
grant all on public.profiles, public.data_rooms, public.data_room_members,
  public.folders, public.folder_permissions, public.documents,
  public.document_versions to service_role;
revoke all on public.audit_logs from service_role;
grant select, insert on public.audit_logs to service_role;

create policy read on public.profiles for select to authenticated
  using (id = auth.uid() or private.is_admin());
create policy read on public.data_rooms for select to authenticated
  using (private.is_admin() or private.is_member(id));
create policy read on public.data_room_members for select to authenticated
  using (user_id = auth.uid() or private.is_admin());
create policy read on public.folder_permissions for select to authenticated
  using (user_id = auth.uid() or private.is_admin());
create policy read on public.folders for select to authenticated
  using (private.is_admin() or private.can_view_folder(id));
create policy read on public.documents for select to authenticated
  using (private.is_admin() or (deleted_at is null and private.can_view_folder(folder_id)));

create policy admin_all on public.data_rooms to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy admin_all on public.data_room_members to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy admin_all on public.folders to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy admin_all on public.folder_permissions to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy admin_all on public.documents to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy admin_all on public.document_versions to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy read on public.audit_logs for select to authenticated
  using (private.is_admin());