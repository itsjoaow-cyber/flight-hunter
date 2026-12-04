-- Shared fixed-window rate limits (src/lib/rate-limit.ts). One row per limiter key; keys are
-- "<name>:<HMAC of identity>", so no IP addresses or user ids are stored.
-- Written and read only by the server with the service-role key. RLS is on with no policies,
-- table grants are revoked, and only service_role may execute the function.
create table public.rate_limits (
  key text primary key check (char_length(key) between 1 and 120),
  window_start timestamptz not null,
  hits integer not null check (hits >= 1)
);
create index rate_limits_window_start_idx on public.rate_limits (window_start);

alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

-- Counts one hit atomically (single upsert, row-locked) and reports the hits in the current window
-- and the milliseconds until it resets. The database clock defines windows for every instance.
create function public.rate_limit_hit(p_key text, p_window_ms integer)
returns table (hits integer, retry_after_ms integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_window interval;
begin
  if p_key is null or char_length(p_key) not between 1 and 120 then
    raise exception 'invalid rate limit key' using errcode = '22023';
  end if;
  if p_window_ms is null or p_window_ms not between 1000 and 86400000 then
    raise exception 'invalid rate limit window' using errcode = '22023';
  end if;
  v_window := p_window_ms * interval '1 millisecond';

  return query
  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, v_now, 1)
  on conflict (key) do update set
    window_start = case when r.window_start + v_window <= v_now then v_now else r.window_start end,
    hits = case when r.window_start + v_window <= v_now then 1 else r.hits + 1 end
  returning r.hits, greatest(0, ceil(extract(epoch from (r.window_start + v_window - v_now)) * 1000))::integer;

  -- Windows are at most one day, so older rows are dead. Prune occasionally instead of on every hit.
  if random() < 0.01 then
    delete from public.rate_limits where window_start < v_now - interval '1 day';
  end if;
end;
$$;

revoke all on function public.rate_limit_hit(text, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, integer) to service_role;
