alter table public.data_room_members
  add column all_access boolean not null default false;

create or replace function private.can_view_folder(fid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with recursive chain as (
    select id, parent_id, data_room_id, deleted_at from public.folders where id = fid
    union
    select f.id, f.parent_id, f.data_room_id, f.deleted_at
    from public.folders f join chain c on f.id = c.parent_id
  )
  select exists (select 1 from chain c
      where private.is_member(c.data_room_id) and (
        exists (select 1 from public.data_room_members m
          where m.data_room_id = c.data_room_id and m.user_id = auth.uid() and m.all_access)
        or exists (select 1 from public.folder_permissions p
          where p.folder_id = c.id and p.user_id = auth.uid())))
    and not exists (select 1 from chain where deleted_at is not null)
$$;

create or replace function public.can_download(p_doc uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with recursive chain as (
    select f.id, f.parent_id, f.data_room_id from public.documents d
      join public.folders f on f.id = d.folder_id where d.id = p_doc
    union
    select f.id, f.parent_id, f.data_room_id from public.folders f
      join chain c on f.id = c.parent_id
  )
  select exists (select 1 from chain c
    join public.data_room_members m on m.data_room_id = c.data_room_id
      and m.user_id = auth.uid() and m.can_view and m.can_download
      and m.revoked_at is null and (m.expires_at is null or m.expires_at > now())
    where m.all_access or exists (select 1 from public.folder_permissions p
      where p.folder_id = c.id and p.user_id = auth.uid() and p.can_download))
$$;

create function private.audit_all_access() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op = 'INSERT' and new.all_access)
     or (tg_op = 'UPDATE' and old.all_access is distinct from new.all_access) then
    insert into public.audit_logs
      (actor_user_id, data_room_id, action, resource_type, resource_id, metadata)
    values (auth.uid(), new.data_room_id,
      'data_room_members.all_access_' || case when new.all_access then 'on' else 'off' end,
      'data_room_members', new.id, jsonb_build_object('user', new.user_id));
  end if;
  return null;
end $$;

create trigger audit_all_access after insert or update on public.data_room_members
  for each row execute function private.audit_all_access();