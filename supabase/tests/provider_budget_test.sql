-- pgTAP tests for the shared provider budget (20261204000001_provider_budget.sql).
-- Run with: supabase test db   (requires Supabase CLI + Docker)
-- NOT YET EXECUTED: written without a local Postgres available. See HANDOFF.md.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Spend already recorded this month seeds the counters: 2 real requests; deduped and budget-refused rows don't count.
insert into public.provider_usage (provider, kind, outcome, deduped) values
  ('budgettest', 'k', 'ok', false), ('budgettest', 'k', 'timeout', false),
  ('budgettest', 'k', 'ok', true), ('budgettest', 'k', 'budget', false);

set local role service_role;
select is((select allowed from public.provider_budget_reserve('budgettest', 3, null)), true, 'third request of the day fits a daily limit of 3');
select is((select used from public.provider_budget where provider = 'budgettest' and period = 'day'), 3, 'seeded from existing spend, then counted');
select results_eq(
  $$ select allowed, period, used from public.provider_budget_reserve('budgettest', 3, null) $$,
  $$ values (false, 'day'::text, 3) $$, 'refused at the daily limit');
select is((select used from public.provider_budget where provider = 'budgettest' and period = 'month'), 3, 'a refusal is not counted');
select is((select allowed from public.provider_budget_reserve('budgettest', 10, 3)), false, 'monthly limit applies too');
select is((select allowed from public.provider_budget_reserve('budgettest', null, null)), true, 'null limits mean unlimited');
select throws_ok($$ select * from public.provider_budget_reserve('', 1, 1) $$, '22023', NULL, 'rejects an empty provider');

set local role authenticated;
select throws_ok($$ select * from public.provider_budget_reserve('serpapi', 1000, 1000) $$, '42501', NULL, 'clients cannot reserve provider budget');
select throws_ok($$ select count(*) from public.provider_budget $$, '42501', NULL, 'clients cannot read provider budget');

select * from finish();
rollback;
