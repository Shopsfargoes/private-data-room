create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  role text not null default 'investor' check (role in ('admin','investor')),
  created_at timestamptz not null default now()
);

create table public.data_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table public.data_room_members (
  id uuid primary key default gen_random_uuid(),
  data_room_id uuid not null references public.data_rooms(id),
  user_id uuid not null references public.profiles(id) on delete cascade,
  can_view boolean not null default true,
  can_download boolean not null default false,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (data_room_id, user_id)
);

create table public.folders (
  id uuid primary key default gen_random_uuid(),
  data_room_id uuid not null references public.data_rooms(id),
  parent_id uuid,
  name text not null check (length(trim(name)) > 0),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, data_room_id),
  foreign key (parent_id, data_room_id) references public.folders(id, data_room_id)
);
create index on public.folders (parent_id);

create table public.folder_permissions (
  folder_id uuid not null references public.folders(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  can_download boolean not null default false,
  primary key (folder_id, user_id)
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  data_room_id uuid not null,
  folder_id uuid not null,
  display_name text not null,
  current_version_id uuid,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (folder_id, data_room_id) references public.folders(id, data_room_id)
);
create index on public.documents (folder_id);

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id),
  version_number int not null,
  storage_path text not null unique,
  original_filename text not null,
  mime_type text,
  size_bytes bigint not null,
  uploaded_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (document_id, version_number),
  unique (id, document_id)
);

alter table public.documents add foreign key (current_version_id, id)
  references public.document_versions(id, document_id);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid,
  data_room_id uuid,
  action text not null,
  resource_type text,
  resource_id uuid,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);