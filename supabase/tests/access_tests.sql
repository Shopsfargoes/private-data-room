begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'test-investor@example.com');
insert into public.data_rooms (id, name) values
  ('10000000-0000-0000-0000-000000000000', 'Test');
insert into public.data_room_members (data_room_id, user_id) values
  ('10000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000001');
insert into public.folders (id, data_room_id, parent_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000000', null, 'Allowed'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000000', '20000000-0000-0000-0000-000000000001', 'Child'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000000', null, 'Hidden');
insert into public.folder_permissions (folder_id, user_id) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001');
insert into storage.objects (bucket_id, name) values ('documents', 'test/file');

do $$
declare n int; blocked boolean;
begin
  blocked := false;
  begin
    update public.folders set parent_id = '20000000-0000-0000-0000-000000000002'
      where id = '20000000-0000-0000-0000-000000000001';
  exception when raise_exception then blocked := true;
  end;
  if not blocked then raise exception 'FAIL: folder cycle allowed'; end if;

  perform set_config('request.jwt.claims',
    '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  set local role authenticated;

  select count(*) into n from public.folders;
  if n <> 2 then raise exception 'FAIL: investor sees % folders, expected 2', n; end if;
  select count(*) into n from storage.objects where bucket_id = 'documents';
  if n <> 0 then raise exception 'FAIL: investor can read storage'; end if;

  blocked := false;
  begin
    insert into public.folders (data_room_id, name)
      values ('10000000-0000-0000-0000-000000000000', 'Intruder');
  exception when insufficient_privilege then blocked := true;
  end;
  if not blocked then raise exception 'FAIL: investor created a folder'; end if;

  blocked := false;
  begin
    update public.profiles set role = 'admin';
  exception when insufficient_privilege then blocked := true;
  end;
  if not blocked then raise exception 'FAIL: investor changed a role'; end if;

  reset role;
  update public.data_room_members set expires_at = now() - interval '1 minute'
    where user_id = '00000000-0000-0000-0000-000000000001';
  set local role authenticated;
  select count(*) into n from public.folders;
  if n <> 0 then raise exception 'FAIL: expired access still works'; end if;

  reset role;
  update public.data_room_members set expires_at = null, revoked_at = now()
    where user_id = '00000000-0000-0000-0000-000000000001';
  set local role authenticated;
  select count(*) into n from public.folders;
  if n <> 0 then raise exception 'FAIL: revoked access still works'; end if;

  set local role anon;
  blocked := false;
  begin
    select count(*) into n from public.folders;
  exception when insufficient_privilege then blocked := true;
  end;
  if not blocked then raise exception 'FAIL: anonymous can query folders'; end if;
  reset role;
end $$;
rollback;
select 'ALL TESTS PASSED' as result;