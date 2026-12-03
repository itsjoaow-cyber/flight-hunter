-- Preserve price scope through alerts, observations and notifications.
-- Existing rows become "unknown"; this never upgrades legacy data to an all-in or fare-only claim.

alter table public.price_alerts
  add column if not exists last_price_coverage text
  check (last_price_coverage is null or last_price_coverage in ('all_in', 'fare_only', 'unknown'));

alter table public.price_observations
  add column if not exists price_coverage text not null default 'unknown'
  check (price_coverage in ('all_in', 'fare_only', 'unknown'));

alter table public.price_notifications
  add column if not exists price_coverage text not null default 'unknown'
  check (price_coverage in ('all_in', 'fare_only', 'unknown'));

comment on column public.price_alerts.last_price_coverage is
  'Coverage of last_price; null when no price has been checked. Legacy missing evidence is unknown.';
comment on column public.price_observations.price_coverage is
  'all_in, fare_only, or unknown. Unknown cannot support a trusted savings claim.';
comment on column public.price_notifications.price_coverage is
  'Coverage scope of the price that triggered this notification.';
