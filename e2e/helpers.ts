/** A date `days` from today (UTC), as YYYY-MM-DD. */
export const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

export const exactSearch = (extra: Record<string, string> = {}) =>
  `/search?${new URLSearchParams({ origin: "NYC", to: "PAR", dateMode: "exact", depart: inDays(60), return: inDays(67), adults: "1", cabin: "economy", currency: "USD", market: "us", ...extra })}`;
