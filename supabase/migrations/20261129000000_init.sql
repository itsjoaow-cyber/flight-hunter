-- Flight Hunter initial schema.
-- Authorization model (mirrors src/lib/store/policy.ts — change both together):
--   * Private rows (group_id is null) are visible only to their owner.
--   * Group rows are visible to members of that group only.
--   * Groups, memberships and invites are only created through SECURITY DEFINER RPCs below.

-- ---------------------------------------------------------------- tables
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id);

create table public.group_invites (
  group_id uuid primary key references public.groups (id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);

create table public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  params jsonb not null check (jsonb_typeof(params) = 'object' and pg_column_size(params) < 4096),
  created_at timestamptz not null default now()
);
create index saved_searches_owner_idx on public.saved_searches (owner_id);
create index saved_searches_group_idx on public.saved_searches (group_id);

create table public.saved_deals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  deal jsonb not null check (jsonb_typeof(deal) = 'object' and pg_column_size(deal) < 8192),
  note text check (char_length(note) <= 280),
  created_at timestamptz not null default now()
);
create index saved_deals_owner_idx on public.saved_deals (owner_id);
create index saved_deals_group_idx on public.saved_deals (group_id);

create table public.deal_reactions (
  deal_id uuid not null references public.saved_deals (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  primary key (deal_id, user_id)
);

create table public.price_alerts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  params jsonb not null check (jsonb_typeof(params) = 'object' and pg_column_size(params) < 4096),
  max_price numeric(10, 2) not null check (max_price > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  last_price numeric(10, 2),
  last_checked_at timestamptz,
  triggered_at timestamptz,
  created_at timestamptz not null default now()
);
create index price_alerts_owner_idx on public.price_alerts (owner_id);

-- ---------------------------------------------------------------- helpers
-- SECURITY DEFINER so policies on group_members can call them without recursive RLS.
create function public.group_role(gid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.group_members where group_id = gid and user_id = auth.uid()
$$;

create function public.is_group_member(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members where group_id = gid and user_id = auth.uid())
$$;

create function public.shares_group_with(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members a
    join public.group_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and b.user_id = other
  )
$$;

create function public.new_invite_code() returns text
language sql volatile set search_path = '' as $$
  select left(replace(gen_random_uuid()::text, '-', ''), 16)
$$;

-- ---------------------------------------------------------------- RPCs
create function public.create_group(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if p_name is null or char_length(trim(p_name)) not between 1 and 60 then
    raise exception 'invalid group name' using errcode = '22023';
  end if;
  insert into public.groups (name, created_by) values (trim(p_name), auth.uid()) returning id into gid;
  insert into public.group_members (group_id, user_id, role) values (gid, auth.uid(), 'owner');
  insert into public.group_invites (group_id, code) values (gid, public.new_invite_code());
  return gid;
end $$;

create function public.join_group(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select group_id into gid from public.group_invites where code = p_code;
  if gid is null then raise exception 'invalid invite' using errcode = 'P0002'; end if;
  insert into public.group_members (group_id, user_id, role) values (gid, auth.uid(), 'member')
  on conflict (group_id, user_id) do nothing;
  return gid;
end $$;

create function public.rotate_invite(p_group uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare c text := public.new_invite_code();
begin
  if coalesce(public.group_role(p_group), '') not in ('owner', 'admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.group_invites set code = c, created_at = now() where group_id = p_group;
  return c;
end $$;

-- Profile row for every new auth user (minimal data: a display name only).
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1), 'Traveller'), 60));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

revoke all on function public.group_role(uuid), public.is_group_member(uuid), public.shares_group_with(uuid),
  public.new_invite_code(), public.create_group(text), public.join_group(text), public.rotate_invite(uuid),
  public.handle_new_user() from public, anon;
grant execute on function public.group_role(uuid), public.is_group_member(uuid), public.shares_group_with(uuid),
  public.create_group(text), public.join_group(text), public.rotate_invite(uuid) to authenticated;

-- ---------------------------------------------------------------- RLS
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_invites enable row level security;
alter table public.saved_searches enable row level security;
alter table public.saved_deals enable row level security;
alter table public.deal_reactions enable row level security;
alter table public.price_alerts enable row level security;

-- anon gets nothing; authenticated is narrowed by the policies below.
revoke all on all tables in schema public from anon;
-- Membership rows: only the role column is ever updatable (no moving rows between groups/users).
revoke insert, update on public.group_members from authenticated;
grant update (role) on public.group_members to authenticated;
revoke insert, update, delete on public.group_invites from authenticated;
revoke insert on public.groups, public.profiles from authenticated;

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_group_with(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy groups_select on public.groups for select to authenticated
  using (public.is_group_member(id));
create policy groups_update on public.groups for update to authenticated
  using (public.group_role(id) in ('owner', 'admin')) with check (public.group_role(id) in ('owner', 'admin'));
create policy groups_delete on public.groups for delete to authenticated
  using (public.group_role(id) = 'owner');

create policy members_select on public.group_members for select to authenticated
  using (public.is_group_member(group_id));
-- Only the owner changes roles, never on the owner row, and can't promote anyone to owner.
create policy members_update on public.group_members for update to authenticated
  using (public.group_role(group_id) = 'owner' and role <> 'owner')
  with check (role in ('admin', 'member'));
create policy members_delete on public.group_members for delete to authenticated
  using (
    (user_id = auth.uid() and role <> 'owner')
    or (public.group_role(group_id) = 'owner' and role <> 'owner')
    or (public.group_role(group_id) = 'admin' and role = 'member')
  );

create policy invites_select on public.group_invites for select to authenticated
  using (public.group_role(group_id) in ('owner', 'admin'));

create policy searches_select on public.saved_searches for select to authenticated
  using ((group_id is null and owner_id = auth.uid()) or (group_id is not null and public.is_group_member(group_id)));
create policy searches_insert on public.saved_searches for insert to authenticated
  with check (owner_id = auth.uid() and (group_id is null or public.is_group_member(group_id)));
create policy searches_update on public.saved_searches for update to authenticated
  using (owner_id = auth.uid() and (group_id is null or public.is_group_member(group_id)))
  with check (owner_id = auth.uid() and (group_id is null or public.is_group_member(group_id)));
create policy searches_delete on public.saved_searches for delete to authenticated
  using (
    (group_id is null and owner_id = auth.uid())
    or (group_id is not null and ((owner_id = auth.uid() and public.is_group_member(group_id)) or public.group_role(group_id) in ('owner', 'admin')))
  );

create policy deals_select on public.saved_deals for select to authenticated
  using ((group_id is null and owner_id = auth.uid()) or (group_id is not null and public.is_group_member(group_id)));
create policy deals_insert on public.saved_deals for insert to authenticated
  with check (owner_id = auth.uid() and (group_id is null or public.is_group_member(group_id)));
create policy deals_update on public.saved_deals for update to authenticated
  using (owner_id = auth.uid() and (group_id is null or public.is_group_member(group_id)))
  with check (owner_id = auth.uid() and (group_id is null or public.is_group_member(group_id)));
create policy deals_delete on public.saved_deals for delete to authenticated
  using (
    (group_id is null and owner_id = auth.uid())
    or (group_id is not null and ((owner_id = auth.uid() and public.is_group_member(group_id)) or public.group_role(group_id) in ('owner', 'admin')))
  );

-- Reactions only on group deals, only by members of that group.
create policy reactions_select on public.deal_reactions for select to authenticated
  using (exists (select 1 from public.saved_deals d where d.id = deal_id and d.group_id is not null and public.is_group_member(d.group_id)));
create policy reactions_insert on public.deal_reactions for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.saved_deals d where d.id = deal_id and d.group_id is not null and public.is_group_member(d.group_id)));
create policy reactions_update on public.deal_reactions for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.saved_deals d where d.id = deal_id and d.group_id is not null and public.is_group_member(d.group_id)));
create policy reactions_delete on public.deal_reactions for delete to authenticated
  using (user_id = auth.uid());

create policy alerts_all on public.price_alerts for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
