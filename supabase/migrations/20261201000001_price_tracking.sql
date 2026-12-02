-- Price history and in-app alert notifications.
-- Authorization (mirrors can.track / can.ownRow in src/lib/store/policy.ts; change both together):
--   * Rows are visible to and deletable by their owner only.
--   * Observations attach only to the owner's own alert or private (group_id is null) saved search.
--   * Notifications attach only to the owner's own alert; only read_at is updatable.

create table public.price_observations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  alert_id uuid references public.price_alerts (id) on delete cascade,
  search_id uuid references public.saved_searches (id) on delete cascade,
  observed_at timestamptz not null default now(),
  price_total numeric(10, 2) not null check (price_total >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  data_kind text not null check (data_kind in ('live', 'cached', 'test', 'sample')),
  provider text not null check (char_length(provider) between 1 and 40),
  adults smallint not null check (adults between 1 and 9),
  depart_date date not null,
  return_date date,
  check (num_nonnulls(alert_id, search_id) = 1)
);
create index price_observations_alert_idx on public.price_observations (alert_id, observed_at desc);
create index price_observations_search_idx on public.price_observations (search_id, observed_at desc);

create table public.price_notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  alert_id uuid not null references public.price_alerts (id) on delete cascade,
  price_total numeric(10, 2) not null check (price_total >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  data_kind text not null check (data_kind in ('live', 'cached', 'test', 'sample')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index price_notifications_owner_idx on public.price_notifications (owner_id, created_at desc);
create index price_notifications_alert_idx on public.price_notifications (alert_id, created_at desc);

alter table public.price_observations enable row level security;
alter table public.price_notifications enable row level security;

revoke all on public.price_observations, public.price_notifications from anon;
-- Observations are an append-only log; notifications can only be marked read.
revoke update on public.price_observations from authenticated;
revoke update on public.price_notifications from authenticated;
grant update (read_at) on public.price_notifications to authenticated;

create policy observations_select on public.price_observations for select to authenticated
  using (owner_id = auth.uid());
create policy observations_insert on public.price_observations for insert to authenticated
  with check (
    owner_id = auth.uid()
    and (
      (alert_id is not null and exists (select 1 from public.price_alerts a where a.id = alert_id and a.owner_id = auth.uid()))
      or (search_id is not null and exists (
        select 1 from public.saved_searches s where s.id = search_id and s.owner_id = auth.uid() and s.group_id is null))
    )
  );
create policy observations_delete on public.price_observations for delete to authenticated
  using (owner_id = auth.uid());

create policy notifications_select on public.price_notifications for select to authenticated
  using (owner_id = auth.uid());
create policy notifications_insert on public.price_notifications for insert to authenticated
  with check (owner_id = auth.uid() and exists (select 1 from public.price_alerts a where a.id = alert_id and a.owner_id = auth.uid()));
create policy notifications_update on public.price_notifications for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy notifications_delete on public.price_notifications for delete to authenticated
  using (owner_id = auth.uid());
