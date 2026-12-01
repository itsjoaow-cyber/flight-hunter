-- Provider usage ledger (src/lib/usage/ledger.ts). One row per outbound provider request.
-- Written and read only by the server with the service-role key, which bypasses RLS.
-- RLS is on with no policies and table grants are revoked, so anon/authenticated clients get nothing.
create table public.provider_usage (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  provider text not null check (char_length(provider) between 1 and 40),
  kind text not null check (char_length(kind) <= 120),
  outcome text not null check (char_length(outcome) <= 40),
  deduped boolean not null default false,
  url text not null default '' check (char_length(url) <= 8192)
);
create index provider_usage_at_idx on public.provider_usage (at);

alter table public.provider_usage enable row level security;
revoke all on public.provider_usage from anon, authenticated;
