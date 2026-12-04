-- Shared provider request budgets (src/lib/usage/ledger.ts). One counter row per provider per UTC
-- day and per UTC month, so every server instance enforces the same budget atomically.
-- Written and read only by the server with the service-role key. RLS is on with no policies,
-- table grants are revoked, and only service_role may execute the function.
create table public.provider_budget (
  provider text not null check (char_length(provider) between 1 and 40),
  period text not null check (period in ('day', 'month')),
  period_start date not null,
  used integer not null check (used >= 0),
  primary key (provider, period, period_start)
);

alter table public.provider_budget enable row level security;
revoke all on public.provider_budget from anon, authenticated;

-- The reserve function counts this provider's logged spend for the current day and month on every call.
create index provider_usage_provider_at_idx on public.provider_usage (provider, at);

-- Reserves one outbound request if it fits both limits, and counts it. A null limit means no limit.
-- The caller passes limits that already exclude the checkout reserve for discovery requests.
-- Rows are locked in a fixed order (day, then month), so concurrent calls serialize without deadlocks.
-- The database clock defines the UTC day and month for every instance.
-- Catch-up: the counter never drops below the spend logged in provider_usage for the period (not
-- shared, not refused by budget). That seeds it on first use, so a deploy mid-month keeps what was
-- already spent, and it also counts requests from instances that log usage but don't reserve here,
-- such as old code still serving during a rolling deploy. Their requests count once they are logged
-- (after the response), so overlap can overshoot by at most the requests old instances have in flight.
create function public.provider_budget_reserve(p_provider text, p_daily_limit integer, p_monthly_limit integer)
returns table (allowed boolean, period text, used integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_day date := (v_now at time zone 'utc')::date;
  v_month date := date_trunc('month', v_day)::date;
  v_day_used integer;
  v_month_used integer;
begin
  if p_provider is null or char_length(p_provider) not between 1 and 40 then
    raise exception 'invalid provider' using errcode = '22023';
  end if;
  if p_daily_limit < 0 or p_monthly_limit < 0 then
    raise exception 'invalid budget limit' using errcode = '22023';
  end if;

  insert into public.provider_budget (provider, period, period_start, used)
  values (p_provider, 'day', v_day, 0), (p_provider, 'month', v_month, 0)
  on conflict do nothing;

  select b.used into v_day_used from public.provider_budget b
  where b.provider = p_provider and b.period = 'day' and b.period_start = v_day for update;
  select b.used into v_month_used from public.provider_budget b
  where b.provider = p_provider and b.period = 'month' and b.period_start = v_month for update;

  select greatest(v_day_used, count(*) filter (where u.at >= (v_day::timestamp at time zone 'utc'))::integer),
         greatest(v_month_used, count(*)::integer)
    into v_day_used, v_month_used
  from public.provider_usage u
  where u.provider = p_provider and not u.deduped and u.outcome <> 'budget'
    and u.at >= (v_month::timestamp at time zone 'utc');

  if p_daily_limit is not null and v_day_used >= p_daily_limit then
    return query select false, 'day'::text, v_day_used;
    return;
  end if;
  if p_monthly_limit is not null and v_month_used >= p_monthly_limit then
    return query select false, 'month'::text, v_month_used;
    return;
  end if;

  update public.provider_budget b set used = case b.period when 'day' then v_day_used else v_month_used end + 1
  where b.provider = p_provider and ((b.period = 'day' and b.period_start = v_day) or (b.period = 'month' and b.period_start = v_month));

  -- Budgets only look at the current day and month. Prune occasionally instead of on every call.
  if random() < 0.01 then
    delete from public.provider_budget b where b.period_start < v_month - 62;
  end if;

  return query select true, null::text, v_day_used + 1;
end;
$$;

revoke all on function public.provider_budget_reserve(text, integer, integer) from public, anon, authenticated;
grant execute on function public.provider_budget_reserve(text, integer, integer) to service_role;
