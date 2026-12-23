-- Christmas Santa database schema for Supabase
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Santa Friend',
  created_at timestamptz not null default now()
);

create table if not exists public.friend_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.friend_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.friend_groups(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  assigned_to uuid not null references auth.users(id) on delete cascade,
  title text not null,
  details text not null default '',
  status text not null default 'pending' check (status in ('pending','done')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.friend_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create or replace function public.join_group_by_code(code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare target_group uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select id into target_group from public.friend_groups
  where invite_code = upper(trim(code));
  if target_group is null then raise exception 'Invite code not found'; end if;
  insert into public.group_members(group_id, user_id)
  values (target_group, auth.uid()) on conflict do nothing;
  return target_group;
end;
$$;

alter table public.profiles enable row level security;
alter table public.friend_groups enable row level security;
alter table public.group_members enable row level security;
alter table public.tasks enable row level security;
alter table public.messages enable row level security;

create policy "profiles visible to signed in users" on public.profiles
for select to authenticated using (true);
create policy "users create own profile" on public.profiles
for insert to authenticated with check (auth.uid() = id);
create policy "users update own profile" on public.profiles
for update to authenticated using (auth.uid() = id);

create policy "members can view their groups" on public.friend_groups
for select to authenticated using (
  exists(select 1 from public.group_members gm where gm.group_id = id and gm.user_id = auth.uid())
);
create policy "signed in users create groups" on public.friend_groups
for insert to authenticated with check (created_by = auth.uid());
create policy "members can view membership" on public.group_members
for select to authenticated using (
  exists(select 1 from public.group_members mine where mine.group_id = group_id and mine.user_id = auth.uid())
);
create policy "users can join themselves" on public.group_members
for insert to authenticated with check (user_id = auth.uid());

create policy "group members view tasks" on public.tasks
for select to authenticated using (
  exists(select 1 from public.group_members gm where gm.group_id = tasks.group_id and gm.user_id = auth.uid())
);
create policy "group members create tasks" on public.tasks
for insert to authenticated with check (
  created_by = auth.uid() and exists(select 1 from public.group_members gm where gm.group_id = tasks.group_id and gm.user_id = auth.uid())
);
create policy "assignee or creator updates tasks" on public.tasks
for update to authenticated using (created_by = auth.uid() or assigned_to = auth.uid())
with check (created_by = auth.uid() or assigned_to = auth.uid());

create policy "group members view messages" on public.messages
for select to authenticated using (
  exists(select 1 from public.group_members gm where gm.group_id = messages.group_id and gm.user_id = auth.uid())
);
create policy "group members send messages" on public.messages
for insert to authenticated with check (
  user_id = auth.uid() and exists(select 1 from public.group_members gm where gm.group_id = messages.group_id and gm.user_id = auth.uid())
);

-- Enable Realtime for live task and chat updates in Supabase Dashboard if not already enabled.
grant execute on function public.join_group_by_code(text) to authenticated;