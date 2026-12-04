-- pgTAP RLS boundary tests. Run with: supabase test db   (requires Supabase CLI + Docker)
-- NOT YET EXECUTED: written without a local Postgres available. See HANDOFF.md.
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-00000000000a', 'a@test.local', '{"display_name":"A"}'),
  ('00000000-0000-4000-8000-00000000000b', 'b@test.local', '{"display_name":"B"}'),
  ('00000000-0000-4000-8000-00000000000c', 'c@test.local', '{"display_name":"C"}');

create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

set local role authenticated;

-- A creates a group and private + group content.
select pg_temp.login('00000000-0000-4000-8000-00000000000a');
create temp table t_ids as select public.create_group('Crew') as gid;
grant select on t_ids to authenticated;
insert into public.saved_deals (group_id, deal) values (null, '{"p":1}');
insert into public.saved_deals (group_id, deal) select gid, '{"p":2}' from t_ids;
insert into public.price_alerts (name, params, max_price, currency) values ('x', '{}', 10, 'EUR');
select is((select count(*) from public.saved_deals)::int, 2, 'owner sees own private + group deal');

-- B joins via invite code (read as A, who is owner).
create temp table t_code as select code from public.group_invites;
grant select on t_code to authenticated;
select is((select count(*) from t_code)::int, 1, 'owner can read invite code');

select pg_temp.login('00000000-0000-4000-8000-00000000000b');
select is((select count(*) from public.group_invites)::int, 0, 'non-member cannot read invite codes');
select lives_ok($$ select public.join_group((select code from t_code)) $$, 'join with valid code');
select is((select count(*) from public.saved_deals)::int, 1, 'member sees group deal only, not owner private deal');
select is((select count(*) from public.price_alerts)::int, 0, 'alerts are owner-only');
select is((select count(*) from public.group_invites)::int, 0, 'plain member cannot read invite code');
select throws_ok($$ select public.rotate_invite((select gid from t_ids)) $$, '42501', NULL, 'member cannot rotate invite');
select throws_ok(
  $$ insert into public.saved_deals (owner_id, deal) values ('00000000-0000-4000-8000-00000000000a', '{}') $$,
  '42501', NULL, 'cannot insert rows as another user');
update public.group_members set role = 'owner' where user_id = '00000000-0000-4000-8000-00000000000b';
select is((select role from public.group_members where user_id = '00000000-0000-4000-8000-00000000000b'), 'member', 'member cannot self-promote');

-- C is an outsider.
select pg_temp.login('00000000-0000-4000-8000-00000000000c');
select is((select count(*) from public.groups)::int, 0, 'outsider sees no groups');
select throws_ok(
  $$ insert into public.saved_deals (group_id, deal) select gid, '{}' from t_ids $$,
  '42501', NULL, 'outsider cannot share into group');
select throws_ok($$ select count(*) from public.provider_usage $$, '42501', NULL, 'clients cannot read provider usage');
select throws_ok(
  $$ insert into public.provider_usage (provider, kind, outcome) values ('serpapi', 'x', 'ok') $$,
  '42501', NULL, 'clients cannot write provider usage');
select throws_ok($$ select count(*) from public.rate_limits $$, '42501', NULL, 'clients cannot read rate limits');
select throws_ok(
  $$ insert into public.rate_limits (key, window_start, hits) values ('search:x', now(), 1) $$,
  '42501', NULL, 'clients cannot write rate limits');
select throws_ok($$ select * from public.rate_limit_hit('search:x', 60000) $$, '42501', NULL, 'clients cannot spend or reset rate limits');

-- Price tracking (20261201000001_price_tracking.sql): owner-only, own alert / private search only.
select pg_temp.login('00000000-0000-4000-8000-00000000000a');
insert into public.saved_searches (group_id, name, params) select gid, 'crew', '{}' from t_ids;
create temp table t_track as select
  (select id from public.price_alerts) as aid,
  (select id from public.saved_searches where group_id is not null) as gsid;
grant select on t_track to authenticated;
select lives_ok(
  $$ insert into public.price_observations (alert_id, price_total, currency, data_kind, provider, adults, depart_date)
     select aid, 9, 'EUR', 'sample', 'demo', 1, '2027-01-10' from t_track $$,
  'owner records an observation on own alert');
select lives_ok(
  $$ insert into public.price_notifications (alert_id, price_total, currency, data_kind) select aid, 9, 'EUR', 'sample' from t_track $$,
  'owner creates a notification for own alert');
select throws_ok(
  $$ insert into public.price_observations (search_id, price_total, currency, data_kind, provider, adults, depart_date)
     select gsid, 9, 'EUR', 'sample', 'demo', 1, '2027-01-10' from t_track $$,
  '42501', NULL, 'no personal price history on group searches');

select pg_temp.login('00000000-0000-4000-8000-00000000000b');
select is((select count(*) from public.price_observations)::int, 0, 'observations are owner-only');
select is((select count(*) from public.price_notifications)::int, 0, 'notifications are owner-only');
select throws_ok(
  $$ insert into public.price_observations (alert_id, price_total, currency, data_kind, provider, adults, depart_date)
     select aid, 1, 'EUR', 'live', 'x', 1, '2027-01-10' from t_track $$,
  '42501', NULL, 'cannot record history on another user''s alert');
select throws_ok(
  $$ insert into public.price_notifications (alert_id, price_total, currency, data_kind) select aid, 1, 'EUR', 'live' from t_track $$,
  '42501', NULL, 'cannot create a notification on another user''s alert');
update public.price_notifications set read_at = now();

select pg_temp.login('00000000-0000-4000-8000-00000000000a');
select is((select count(*) from public.price_notifications where read_at is null)::int, 1, 'other users cannot mark notifications read');
select throws_ok($$ update public.price_notifications set price_total = 1 $$, '42501', NULL, 'only read_at is updatable on notifications');
update public.price_notifications set read_at = now();
select is((select count(*) from public.price_notifications where read_at is not null)::int, 1, 'owner marks a notification read');
select throws_ok($$ update public.price_observations set price_total = 1 $$, '42501', NULL, 'observations are append-only');

select * from finish();
rollback;
