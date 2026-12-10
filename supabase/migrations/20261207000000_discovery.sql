-- Discovery engine storage (docs/discovery-engine.md, issue #145). Nothing here runs anything: the engine is off by default.
-- Authorization (mirrors can.viewDiscoveryDeal in src/lib/store/policy.ts; change both together):
--   * discovery_snapshots, discovery_runs and discovery_lease: server only (service role). RLS on, no policies, grants revoked.
--   * discovery_deals: anyone (anon and authenticated) may read published rows that have not expired and are cached or
--     verified, through an explicit column list (no run_id, no published flag). Nobody but the service role writes.
--     The app additionally hides cached rows unless DISCOVERY_PUBLISH_CACHED=1 (stricter than RLS, never looser).
-- No table holds personal data: there is no user id, search, IP or email anywhere in this file.

-- Cheapest cached prices we recorded (Travelpayouts), the baseline history. Per adult, economy, fare only.
create table public.discovery_snapshots (
  id bigint generated always as identity primary key,
  provider text not null check (char_length(provider) between 1 and 40),
  origin text not null check (origin ~ '^[A-Z]{3}$'),
  destination text not null check (destination ~ '^[A-Z]{3}$'),
  depart_date date not null,
  return_date date not null check (return_date > depart_date),
  nights smallint not null check (nights between 1 and 60),
  adults smallint not null check (adults between 1 and 9),
  cabin text not null check (cabin in ('economy', 'premium_economy', 'business', 'first')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  market text not null check (market ~ '^[a-z]{2}$'),
  price_coverage text not null check (price_coverage in ('all_in', 'fare_only', 'unknown')),
  connection_scope text not null check (connection_scope in ('nonstop', 'protected', 'self_transfer', 'unknown')),
  stops smallint not null check (stops between 0 and 9),
  price numeric(10, 2) not null check (price > 0),
  provider_expires_at timestamptz,
  fetched_at timestamptz not null default now(),
  run_id uuid not null
);
create index discovery_snapshots_scope_idx on public.discovery_snapshots (origin, destination, currency, market, fetched_at);
create index discovery_snapshots_fetched_idx on public.discovery_snapshots (fetched_at);

-- One row per run attempt. Fixed reason codes only; never URLs, tokens or provider bodies.
create table public.discovery_runs (
  id uuid primary key default gen_random_uuid(),
  trigger text not null check (trigger in ('scheduled', 'manual')),
  slot text not null check (slot ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}$'),
  dry_run boolean not null default false,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'ok', 'partial', 'skipped', 'failed')),
  reason text check (reason is null or reason ~ '^[a-z_]{1,40}$'),
  tp_requests integer not null default 0 check (tp_requests >= 0),
  serp_requests integer not null default 0 check (serp_requests >= 0),
  candidates integer not null default 0 check (candidates >= 0),
  verified integer not null default 0 check (verified >= 0),
  published integer not null default 0 check (published >= 0)
);
create index discovery_runs_slot_idx on public.discovery_runs (slot, status);
create index discovery_runs_started_idx on public.discovery_runs (started_at desc);

-- A single-row lease so two runs never overlap.
create table public.discovery_lease (
  id smallint primary key default 1 check (id = 1),
  holder uuid not null,
  until timestamptz not null
);

-- Deals shown on the public Deals page. Cached and live prices are separate columns and are never merged.
create table public.discovery_deals (
  id uuid primary key default gen_random_uuid(),
  scope_key text not null unique check (char_length(scope_key) between 1 and 200),
  origin text not null check (origin ~ '^[A-Z]{3}$'),
  destination text not null check (destination ~ '^[A-Z]{3}$'),
  depart_date date not null,
  return_date date not null check (return_date > depart_date),
  adults smallint not null check (adults between 1 and 9),
  cabin text not null check (cabin in ('economy', 'premium_economy', 'business', 'first')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  market text not null check (market ~ '^[a-z]{2}$'),
  stops smallint not null check (stops between 0 and 9),
  carrier text check (carrier is null or char_length(carrier) <= 120),
  -- Cached side (Travelpayouts): the price other travellers found, and when we fetched it.
  cached_price numeric(10, 2) not null check (cached_price > 0),
  cached_fetched_at timestamptz not null,
  cached_price_coverage text not null check (cached_price_coverage in ('all_in', 'fare_only', 'unknown')),
  cached_booking_url text not null check (cached_booking_url ~ '^https://' and char_length(cached_booking_url) <= 2048),
  -- Live side (SerpApi recheck): present only once verified.
  live_price numeric(10, 2) check (live_price is null or live_price > 0),
  live_price_is_estimate boolean,
  live_checked_at timestamptz,
  live_price_coverage text check (live_price_coverage is null or live_price_coverage in ('all_in', 'fare_only', 'unknown')),
  google_price_level text check (google_price_level is null or google_price_level in ('low', 'typical', 'high')),
  google_typical_low numeric(10, 2) check (google_typical_low is null or google_typical_low > 0),
  google_typical_high numeric(10, 2) check (google_typical_high is null or google_typical_high > 0),
  -- Signals behind the cached claim (cached price vs our cached history).
  history_points integer check (history_points is null or history_points >= 0),
  history_days integer check (history_days is null or history_days >= 0),
  history_median numeric(10, 2) check (history_median is null or history_median > 0),
  cached_percent_below smallint check (cached_percent_below is null or cached_percent_below between 0 and 100),
  live_rule text check (live_rule is null or live_rule in ('le_cached')),
  status text not null check (status in ('cached', 'verified', 'stale', 'expired')),
  exceptional boolean not null default false,
  published boolean not null default false,
  first_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null,
  run_id uuid,
  check (status <> 'verified' or (live_price is not null and live_checked_at is not null and live_price_coverage is not null and live_price_is_estimate is not null)),
  check (not exceptional or (status = 'verified' and live_rule is not null)),
  check (google_typical_low is null or google_typical_high is null or google_typical_low <= google_typical_high)
);
create index discovery_deals_public_idx on public.discovery_deals (published, status, expires_at);

alter table public.discovery_snapshots enable row level security;
alter table public.discovery_runs enable row level security;
alter table public.discovery_lease enable row level security;
alter table public.discovery_deals enable row level security;

revoke all on public.discovery_snapshots, public.discovery_runs, public.discovery_lease, public.discovery_deals from anon, authenticated;

-- Public columns only: run_id and published stay server-side.
grant select (
  id, scope_key, origin, destination, depart_date, return_date, adults, cabin, currency, market, stops, carrier,
  cached_price, cached_fetched_at, cached_price_coverage, cached_booking_url,
  live_price, live_price_is_estimate, live_checked_at, live_price_coverage, google_price_level, google_typical_low, google_typical_high,
  history_points, history_days, history_median, cached_percent_below, live_rule,
  status, exceptional, first_seen_at, updated_at, expires_at
) on public.discovery_deals to anon, authenticated;

create policy discovery_deals_public_read on public.discovery_deals for select to anon, authenticated
  using (published and status in ('cached', 'verified') and expires_at > now());

-- Takes the lease for p_ttl_seconds if it is free or expired. Returns true when this holder now has it.
create function public.discovery_lease_acquire(p_holder uuid, p_ttl_seconds integer)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_got boolean;
begin
  if p_holder is null then
    raise exception 'invalid holder' using errcode = '22023';
  end if;
  if p_ttl_seconds is null or p_ttl_seconds not between 10 and 3600 then
    raise exception 'invalid lease ttl' using errcode = '22023';
  end if;
  insert into public.discovery_lease as l (id, holder, until)
  values (1, p_holder, v_now + p_ttl_seconds * interval '1 second')
  on conflict (id) do update set holder = excluded.holder, until = excluded.until
    where l.until <= v_now
  returning true into v_got;
  return coalesce(v_got, false);
end;
$$;

-- Releases the lease if this holder has it. Returns true when it was released.
create function public.discovery_lease_release(p_holder uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_done boolean;
begin
  update public.discovery_lease set until = clock_timestamp() - interval '1 millisecond'
  where id = 1 and holder = p_holder and until > clock_timestamp()
  returning true into v_done;
  return coalesce(v_done, false);
end;
$$;

revoke all on function public.discovery_lease_acquire(uuid, integer) from public, anon, authenticated;
revoke all on function public.discovery_lease_release(uuid) from public, anon, authenticated;
grant execute on function public.discovery_lease_acquire(uuid, integer) to service_role;
grant execute on function public.discovery_lease_release(uuid) to service_role;
