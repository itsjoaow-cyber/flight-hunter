-- pgTAP tests for discovery storage (20261207000000_discovery.sql). Run with: supabase test db   (requires Supabase CLI + Docker)
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

-- Seed as the migration owner. Common columns for a valid row.
create temp table t_base as select
  'EWR'::text as origin, 'LIS'::text as destination, (current_date + 30) as depart_date, (current_date + 37) as return_date,
  1::smallint as adults, 'economy'::text as cabin, 'USD'::text as currency, 'us'::text as market, 0::smallint as stops,
  398.00::numeric as cached_price, now() - interval '3 hours' as cached_fetched_at, 'fare_only'::text as cached_price_coverage,
  'https://www.aviasales.com/search/EWR0101LIS0801'::text as cached_booking_url;
grant select on t_base to anon, authenticated, service_role;

insert into public.discovery_deals (scope_key, origin, destination, depart_date, return_date, adults, cabin, currency, market, stops,
  cached_price, cached_fetched_at, cached_price_coverage, cached_booking_url,
  live_price, live_price_is_estimate, live_checked_at, live_price_coverage, live_rule, status, exceptional, published, expires_at, run_id)
select k, origin, destination, depart_date, return_date, adults, cabin, currency, market, stops,
  cached_price, cached_fetched_at, cached_price_coverage, cached_booking_url,
  case when st = 'verified' then 390.00 end, case when st = 'verified' then true end, case when st = 'verified' then now() end,
  case when st = 'verified' then 'fare_only' end, case when ex then 'le_cached' end, st, ex, pub, exp, gen_random_uuid()
from t_base, (values
  ('pub-verified', 'verified', true, true, now() + interval '1 day'),
  ('pub-cached', 'cached', false, true, now() + interval '1 day'),
  ('unpublished', 'verified', false, false, now() + interval '1 day'),
  ('expired', 'verified', false, true, now() - interval '1 minute'),
  ('stale', 'stale', false, true, now() + interval '1 day')
) as v(k, st, ex, pub, exp);

insert into public.discovery_snapshots (provider, origin, destination, depart_date, return_date, nights, adults, cabin, currency, market,
  price_coverage, connection_scope, stops, price, run_id)
values ('travelpayouts', 'EWR', 'LIS', current_date + 30, current_date + 37, 7, 1, 'economy', 'USD', 'us', 'fare_only', 'nonstop', 0, 410, gen_random_uuid());
insert into public.discovery_runs (trigger, slot) values ('scheduled', '2026-12-07T06');

-- Anonymous visitors: published, unexpired, cached or verified rows only.
set local role anon;
select results_eq($$ select scope_key from public.discovery_deals order by scope_key $$,
  $$ values ('pub-cached'::text), ('pub-verified'::text) $$, 'anon reads only published, unexpired, cached or verified deals');
select lives_ok($$ select origin, cached_price, live_price, live_checked_at, exceptional, expires_at from public.discovery_deals $$, 'anon can read the public columns');
select throws_ok($$ select run_id from public.discovery_deals $$, '42501', NULL, 'anon cannot read run_id');
select throws_ok($$ select published from public.discovery_deals $$, '42501', NULL, 'anon cannot read the published flag');
select throws_ok($$ insert into public.discovery_deals (scope_key, origin, destination, depart_date, return_date, adults, cabin, currency, market, stops,
  cached_price, cached_fetched_at, cached_price_coverage, cached_booking_url, status, expires_at)
  select 'evil', origin, destination, depart_date, return_date, adults, cabin, currency, market, stops,
  1, cached_fetched_at, cached_price_coverage, cached_booking_url, 'verified', now() + interval '1 day' from t_base $$,
  '42501', NULL, 'anon cannot insert deals');
select throws_ok($$ update public.discovery_deals set cached_price = 1 $$, '42501', NULL, 'anon cannot update deals');
select throws_ok($$ delete from public.discovery_deals $$, '42501', NULL, 'anon cannot delete deals');
select throws_ok($$ select count(*) from public.discovery_snapshots $$, '42501', NULL, 'anon cannot read snapshots');
select throws_ok($$ select count(*) from public.discovery_runs $$, '42501', NULL, 'anon cannot read runs');
select throws_ok($$ select count(*) from public.discovery_lease $$, '42501', NULL, 'anon cannot read the lease');
select throws_ok($$ select public.discovery_lease_acquire(gen_random_uuid(), 60) $$, '42501', NULL, 'anon cannot take the lease');
select throws_ok($$ select public.discovery_lease_release(gen_random_uuid()) $$, '42501', NULL, 'anon cannot release the lease');

-- Signed-in users get exactly the same public view and nothing more.
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-00000000000a', 'role', 'authenticated')::text, true);
set local role authenticated;
select results_eq($$ select scope_key from public.discovery_deals order by scope_key $$,
  $$ values ('pub-cached'::text), ('pub-verified'::text) $$, 'authenticated users read the same published deals');
select throws_ok($$ update public.discovery_deals set cached_price = 1 $$, '42501', NULL, 'authenticated users cannot update deals');
select throws_ok($$ select count(*) from public.discovery_snapshots $$, '42501', NULL, 'authenticated users cannot read snapshots');
select throws_ok($$ select public.discovery_lease_release(gen_random_uuid()) $$, '42501', NULL, 'authenticated users cannot release the lease');

-- The lease: exclusive while held, released only by its holder, reclaimable after expiry.
reset role;
set local role service_role;
create temp table t_holders as select gen_random_uuid() as a, gen_random_uuid() as b;
select is(public.discovery_lease_acquire((select a from t_holders), 60), true, 'the first run takes the free lease');
select is(public.discovery_lease_acquire((select b from t_holders), 60), false, 'a second run cannot take a held lease');
select is(public.discovery_lease_release((select b from t_holders)), false, 'only the holder can release the lease');
select is(public.discovery_lease_release((select a from t_holders)), true, 'the holder releases the lease');
select is(public.discovery_lease_acquire((select b from t_holders), 60), true, 'a released lease can be taken');
reset role;
update public.discovery_lease set until = now() - interval '1 second';
set local role service_role;
select is(public.discovery_lease_acquire((select a from t_holders), 60), true, 'an expired lease is reclaimed');
select throws_ok($$ select public.discovery_lease_acquire(gen_random_uuid(), 5) $$, '22023', NULL, 'rejects a lease shorter than 10 seconds');

-- The engine writes deals with the service role.
select lives_ok($$ update public.discovery_deals set published = false where scope_key = 'pub-cached' $$, 'service_role can update deals');
select lives_ok($$ insert into public.discovery_deals (scope_key, origin, destination, depart_date, return_date, adults, cabin, currency, market, stops,
  cached_price, cached_fetched_at, cached_price_coverage, cached_booking_url, status, expires_at)
  select 'service-insert', origin, destination, depart_date, return_date, adults, cabin, currency, market, stops,
  cached_price, cached_fetched_at, cached_price_coverage, cached_booking_url, 'cached', now() + interval '1 day' from t_base $$, 'service_role can insert deals');

-- Honest data: a verified row must carry its live price and check time; exceptional requires verified.
reset role;
select throws_ok($$ insert into public.discovery_deals (scope_key, origin, destination, depart_date, return_date, adults, cabin, currency, market, stops,
  cached_price, cached_fetched_at, cached_price_coverage, cached_booking_url, status, expires_at)
  select 'no-live', origin, destination, depart_date, return_date, adults, cabin, currency, market, stops,
  cached_price, cached_fetched_at, cached_price_coverage, cached_booking_url, 'verified', now() + interval '1 day' from t_base $$,
  '23514', NULL, 'a verified deal without a live price is rejected');
select throws_ok($$ insert into public.discovery_deals (scope_key, origin, destination, depart_date, return_date, adults, cabin, currency, market, stops,
  cached_price, cached_fetched_at, cached_price_coverage, cached_booking_url, status, exceptional, expires_at)
  select 'cached-exceptional', origin, destination, depart_date, return_date, adults, cabin, currency, market, stops,
  cached_price, cached_fetched_at, cached_price_coverage, cached_booking_url, 'cached', true, now() + interval '1 day' from t_base $$,
  '23514', NULL, 'a cached-only deal cannot be marked exceptional');

select * from finish();
rollback;
