"use server";

import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { DEMO_COOKIE, signToken, verifyToken } from "@/lib/auth/sign";
import { isDemoAuth, isSupabaseConfigured } from "@/lib/env";
import { safeNext } from "@/lib/auth/safe-next";
import { airports } from "@/lib/airports/server";
import { refreshDuffelTotal } from "@/lib/providers/duffel";
import { BOOKING_HANDOFF_TTL_MS, checkSerpBooking, listSerpReturns, serpapiProvider, type BookingCheck, type ReturnChoice } from "@/lib/providers/serpapi";
import { compareSplit, oneWayInputs, type SplitResult } from "@/lib/deals/split-tickets";
import { PRICE_COVERAGE_LABEL, priceCoverageOf } from "@/lib/deals/compare";
import { runSearch } from "@/lib/providers";
import { ProviderError } from "@/lib/providers/types";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp, limitVisitor } from "@/lib/visitor";
import { parseSearch, searchToParams } from "@/lib/search/schema";
import { DEMO_PERSONAS } from "@/lib/store/demo-db";
import { AuthzError, UUID_RE } from "@/lib/store/policy";
import type { DataStore } from "@/lib/store/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MARKET_LABELS, type Deal, type PriceAlert, type SearchInput } from "@/lib/types";
import { pickDue, recordCheck } from "@/lib/tracking";
import { itineraryKey } from "@/lib/deals/market-compare";
import { DATE_CHECK_BATCH, MAX_FLEX, cellKey, type Observation } from "@/lib/deals/date-matrix";
import { getObservation, obsKey } from "@/lib/observations";

export interface ActionState {
  error?: string;
  ok?: string;
}

const uuid = z.string().regex(UUID_RE);
const optGroup = z.preprocess((v) => (v === "" || v == null ? null : v), uuid.nullable());


/** Runs a mutation as the signed-in user and converts failures into safe, user-facing messages. */
async function withStore(fn: (store: DataStore, userId: string) => Promise<ActionState | void>): Promise<ActionState> {
  const s = await getSession();
  if (!s) return { error: "Your session has expired. Please sign in again." };
  try {
    return (await fn(s.store, s.user.id)) ?? {};
  } catch (e) {
    if (e instanceof AuthzError) return { error: e.message };
    if (e instanceof z.ZodError) return { error: "Some of the submitted values are invalid." };
    if (e && typeof e === "object" && "digest" in e) throw e; // let redirect()/notFound() propagate
    console.error("[action]", e);
    return { error: "Something went wrong. Please try again." };
  }
}

// ------------------------------------------------------------------ auth
/** Booking checks may use the checkout reserve, so they also have a site-wide ceiling that no set of visitors can exceed. */
async function bookingCheckAllowed(): Promise<boolean> {
  return (await limitVisitor("booking-check", 20, 60 * 60_000)).ok && (await rateLimit("booking-check:all", 60, 60 * 60_000, { failClosed: true })).ok;
}

export async function signInDemo(formData: FormData) {
  if (!isDemoAuth()) redirect("/login");
  const persona = DEMO_PERSONAS.find((p) => p.id === formData.get("persona"));
  if (!persona) redirect("/login");
  // Secure everywhere except a plain-http loopback server: a private demo server on http://127.0.0.1 would otherwise get a
  // cookie the browser silently drops (Chrome only exempts "localhost"), and sign-in would appear to do nothing.
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").replace(/:\d+$/, "").toLowerCase();
  const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(host);
  const https = (h.get("x-forwarded-proto") ?? "").includes("https") || (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https:") || (process.env.NODE_ENV === "production" && !loopback);
  (await cookies()).set(DEMO_COOKIE, signToken("demo-session", persona.id), {
    httpOnly: true,
    sameSite: "lax",
    secure: https,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  redirect(safeNext(formData.get("next")));
}

export async function signInWithEmail(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!isSupabaseConfigured()) return { error: isDemoAuth() ? "Email sign-in needs Supabase configured. Use a demo persona instead." : "Sign-in isn't available on this server yet." };
  const email = z.string().trim().email().max(254).safeParse(formData.get("email"));
  if (!email.success) return { error: "Enter a valid email address." };
  // Sign-in throttling is always per address: a session must not open a separate bucket for sending emails.
  if (!(await rateLimit(`otp:ip:${clientIp(await headers())}`, 5, 15 * 60_000, { failClosed: true })).ok) return { error: "Too many attempts. Try again in a few minutes." };
  const h = await headers();
  // In production the link target must come from config, never from the request's Host header.
  if (process.env.NODE_ENV === "production" && !process.env.NEXT_PUBLIC_SITE_URL) {
    console.error("[auth] NEXT_PUBLIC_SITE_URL is not set; refusing to build a sign-in link from the Host header");
    return { error: "Sign-in isn't available on this server yet." };
  }
  const origin = process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const sb = await createSupabaseServerClient();
  const { error } = await sb.auth.signInWithOtp({
    email: email.data,
    options: { emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(safeNext(formData.get("next")))}` },
  });
  if (error) {
    console.error("[auth] otp", error.message);
    return { error: "We couldn't send the sign-in link. Please try again." };
  }
  // Same message whether or not the account exists (no account enumeration).
  return { ok: "Check your inbox for a sign-in link." };
}

export async function signOut() {
  if (!isSupabaseConfigured()) (await cookies()).delete(DEMO_COOKIE);
  else await (await createSupabaseServerClient()).auth.signOut();
  redirect("/");
}

// ------------------------------------------------------------------ searches
export async function saveSearch(_: ActionState, formData: FormData): Promise<ActionState> {
  return withStore(async (store) => {
    const parsed = parseSearch(Object.fromEntries(new URLSearchParams(String(formData.get("query") ?? ""))), new Date(), airports);
    if (!parsed.ok) return { error: "This search is no longer valid (dates may have passed)." };
    const name = z.string().trim().min(1).max(80).parse(formData.get("name") || "Untitled search");
    const groupId = optGroup.parse(formData.get("groupId"));
    await store.saveSearch(name, parsed.value, groupId);
    revalidatePath("/saved");
    if (groupId) revalidatePath(`/groups/${groupId}`);
    return { ok: groupId ? "Shared with your group" : "Search saved" };
  });
}

export async function deleteSearch(_: ActionState, formData: FormData): Promise<ActionState> {
  return withStore(async (store) => {
    await store.deleteSearch(uuid.parse(formData.get("id")));
    revalidatePath("/saved");
    revalidatePath("/groups/[id]", "page");
  });
}

// ------------------------------------------------------------------ deals
// Deal tokens are signed in the search page (server component), never via an action a client could call.
export async function saveDeal(_: ActionState, formData: FormData): Promise<ActionState> {
  return withStore(async (store) => {
    const json = verifyToken("deal", String(formData.get("token") ?? ""));
    if (!json) return { error: "This result has expired. Run the search again to save it." };
    const deal = JSON.parse(json) as Deal;
    const groupId = optGroup.parse(formData.get("groupId"));
    const note = z.string().trim().max(280).parse(formData.get("note") ?? "") || null;
    await store.saveDeal(deal, groupId, note);
    revalidatePath("/saved");
    if (groupId) revalidatePath(`/groups/${groupId}`);
    return { ok: groupId ? "Shared to group shortlist" : "Added to your shortlist" };
  });
}

export async function deleteDeal(_: ActionState, formData: FormData): Promise<ActionState> {
  return withStore(async (store) => {
    await store.deleteDeal(uuid.parse(formData.get("id")));
    revalidatePath("/saved");
    revalidatePath("/groups/[id]", "page");
    if (formData.get("redirect") === "1") redirect("/saved");
  });
}

export async function reactToDeal(_: ActionState, formData: FormData): Promise<ActionState> {
  return withStore(async (store) => {
    const value = z.enum(["1", "-1", "0"]).parse(formData.get("value"));
    await store.react(uuid.parse(formData.get("id")), value === "0" ? null : (Number(value) as 1 | -1));
    revalidatePath("/groups/[id]", "page");
    revalidatePath("/deals/[id]", "page");
  });
}

// ------------------------------------------------------------------ groups
export async function createGroup(_: ActionState, formData: FormData): Promise<ActionState> {
  let id = "";
  const res = await withStore(async (store) => {
    const name = z.string().trim().min(1, "Name your group").max(60).safeParse(formData.get("name"));
    if (!name.success) return { error: "Group name must be 1 to 60 characters." };
    id = (await store.createGroup(name.data)).id;
  });
  if (id) redirect(`/groups/${id}`);
  return res;
}

export async function joinGroup(_: ActionState, formData: FormData): Promise<ActionState> {
  let id = "";
  const res = await withStore(async (store, userId) => {
    // Invite codes are bearer secrets: throttle guessing.
    if (!(await rateLimit(`join:${userId}`, 10, 10 * 60_000)).ok) return { error: "Too many attempts. Try again in a few minutes." };
    const code = z.string().trim().regex(/^[A-Za-z0-9_-]{8,32}$/).safeParse(formData.get("code"));
    if (!code.success) return { error: "That doesn't look like an invite code." };
    id = (await store.joinGroup(code.data)).id;
  });
  if (id) redirect(`/groups/${id}`);
  return res;
}

export async function rotateInvite(_: ActionState, formData: FormData): Promise<ActionState> {
  return withStore(async (store) => {
    const groupId = uuid.parse(formData.get("groupId"));
    await store.rotateInvite(groupId);
    revalidatePath(`/groups/${groupId}`);
    return { ok: "New invite code created; the old one no longer works." };
  });
}

export async function setMemberRole(_: ActionState, formData: FormData): Promise<ActionState> {
  return withStore(async (store) => {
    const groupId = uuid.parse(formData.get("groupId"));
    await store.setRole(groupId, uuid.parse(formData.get("userId")), z.enum(["admin", "member"]).parse(formData.get("role")));
    revalidatePath(`/groups/${groupId}`);
  });
}

export async function removeMember(_: ActionState, formData: FormData): Promise<ActionState> {
  let left = false;
  const res = await withStore(async (store, me) => {
    const groupId = uuid.parse(formData.get("groupId"));
    const userId = uuid.parse(formData.get("userId"));
    await store.removeMember(groupId, userId);
    left = userId === me;
    revalidatePath(`/groups/${groupId}`);
    revalidatePath("/groups");
  });
  if (left) redirect("/groups");
  return res;
}

// ------------------------------------------------------------------ alerts
export async function createAlert(_: ActionState, formData: FormData): Promise<ActionState> {
  return withStore(async (store) => {
    const parsed = parseSearch(Object.fromEntries(new URLSearchParams(String(formData.get("query") ?? ""))), new Date(), airports);
    if (!parsed.ok) return { error: "This search is no longer valid." };
    const max = z.coerce.number().positive().max(100000).safeParse(formData.get("maxPrice"));
    if (!max.success) return { error: "Enter a target price." };
    const name = z.string().trim().min(1).max(80).parse(formData.get("name") || "Price alert");
    await store.createAlert(name, parsed.value, max.data);
    revalidatePath("/saved");
    return { ok: "Alert saved. Check it any time from Saved." };
  });
}

/** Saved params re-validated against today (dates may have passed), or null. */
const revalidated = (params: SearchInput) => {
  const p = parseSearch(Object.fromEntries(searchToParams(params)), new Date(), airports);
  return p.ok ? p.value : null;
};

async function runAlertCheck(store: DataStore, alert: PriceAlert, params: SearchInput) {
  const outcome = await runSearch(params);
  return { outcome, ...(await recordCheck(store, { kind: "alert", alert }, outcome.deals)) };
}

export async function checkAlert(_: ActionState, formData: FormData): Promise<ActionState> {
  return withStore(async (store, userId) => {
    if (!(await rateLimit(`alert:${userId}`, 10, 60_000)).ok) return { error: "Too many checks. Wait a minute." };
    const id = uuid.parse(formData.get("id"));
    const alert = (await store.listAlerts()).find((a) => a.id === id);
    if (!alert) throw new AuthzError("not_found");
    const params = revalidated(alert.params);
    if (!params) return { error: "This alert's dates have passed. Delete it and create a new one." };
    const { outcome, best, notified } = await runAlertCheck(store, alert, params);
    revalidatePath("/saved");
    if (!best) return { ok: outcome.notices.find((n) => n.level === "error")?.message ?? "No fares found right now." };
    const coverage = priceCoverageOf(best);
    if (coverage === "unknown")
      return { ok: "Checked. This price does not confirm its charges or baggage coverage, so it was not treated as a target hit." };
    const scope = coverage === "all_in" ? "All-in total" : "Fare-only price (bags may cost extra)";
    if (best.priceTotal > alert.maxPrice) return { ok: `Checked. ${scope} is still above your target.` };
    const caveat = best.dataKind === "live" || best.dataKind === "cached" ? "" : ` (${best.dataKind === "sample" ? "sample data" : "sandbox fare"}, not a real price)`;
    return { ok: notified ? `Target hit! ${scope} is at or below your price${caveat}.` : `${scope} is still at or below your target (no lower than last time)${caveat}.` };
  });
}

/** "Check all": at most MAX_CHECKS_PER_CLICK alerts, skipping any checked in the last 6 hours (quota). */
export async function checkAllAlerts(): Promise<ActionState> {
  return withStore(async (store, userId) => {
    const alerts = await store.listAlerts();
    const runnable = alerts.flatMap((alert) => {
      const params = revalidated(alert.params);
      return params ? [{ alert, params, lastCheckedAt: alert.lastCheckedAt }] : [];
    });
    const { due, recent, waiting } = pickDue(runnable);
    let checked = 0;
    let hits = 0;
    for (const { alert, params } of due) {
      if (!(await rateLimit(`alert:${userId}`, 10, 60_000)).ok) break;
      hits += (await runAlertCheck(store, alert, params)).notified ? 1 : 0;
      checked++;
    }
    revalidatePath("/saved");
    const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
    const parts = [
      checked ? `Checked ${plural(checked, "alert")}${hits ? `, ${plural(hits, "new target hit")}` : ""}.` : "Nothing to check right now.",
      recent ? `Skipped ${plural(recent, "alert")} checked in the last 6 hours.` : "",
      waiting + (due.length - checked) > 0 ? `${waiting + due.length - checked} more waiting: tap again to continue.` : "",
      alerts.length > runnable.length ? `${plural(alerts.length - runnable.length, "alert")} with past dates skipped.` : "",
    ];
    return { ok: parts.filter(Boolean).join(" ") };
  });
}

export async function checkSearch(_: ActionState, formData: FormData): Promise<ActionState> {
  return withStore(async (store, userId) => {
    if (!(await rateLimit(`alert:${userId}`, 10, 60_000)).ok) return { error: "Too many checks. Wait a minute." };
    const id = uuid.parse(formData.get("id"));
    const search = (await store.listSearches()).find((s) => s.id === id);
    if (!search) throw new AuthzError("not_found");
    const params = revalidated(search.params);
    if (!params) return { error: "This search's dates have passed. Delete it and save a new one." };
    const outcome = await runSearch(params);
    const { best } = await recordCheck(store, { kind: "search", search }, outcome.deals);
    revalidatePath("/saved");
    return { ok: best ? `Checked. ${PRICE_COVERAGE_LABEL[priceCoverageOf(best)]} history updated.` : (outcome.notices.find((n) => n.level === "error")?.message ?? "No fares found right now.") };
  });
}

export async function markNotificationsRead(_: ActionState, formData: FormData): Promise<ActionState> {
  return withStore(async (store) => {
    const id = formData.get("id");
    await store.markNotificationsRead(id ? uuid.parse(id) : undefined);
    revalidatePath("/saved");
  });
}

export async function deleteAlert(_: ActionState, formData: FormData): Promise<ActionState> {
  return withStore(async (store) => {
    await store.deleteAlert(uuid.parse(formData.get("id")));
    revalidatePath("/saved");
  });
}

export async function refreshOffer(_: ActionState, formData: FormData): Promise<ActionState> {
  const payload = verifyToken("deal", String(formData.get("token") ?? ""));
  if (!payload) return { error: "Run the search again to refresh this offer." };
  const deal: Deal = JSON.parse(payload);
  if (deal.provider !== "duffel" || !["live", "test"].includes(deal.dataKind))
    return { error: "This source does not support offer refresh." };
  if (!(await limitVisitor("refresh", 15, 60_000)).ok ||
      !(await rateLimit(`refresh-offer:${deal.id}`, 15, 60_000)).ok)
    return { error: "Please wait a minute before checking another offer." };
  try {
    return { ok: await refreshDuffelTotal(deal) };
  } catch (error) {
    if (error instanceof ProviderError) {
      if (error.kind === "rate_limited") return { error: "The supplier is busy. Try again shortly." };
      if (error.kind === "auth") return { error: "Supplier price checks are temporarily unavailable." };
    }
    return { error: "The supplier could not reconfirm this offer. Search again for current prices." };
  }
}

/** A return flight the traveller can pick; `token` signs the booking token, price and flights with the deal id. */
export interface ReturnOption extends Omit<ReturnChoice, "bookingToken"> {
  token: string;
}

export interface BookingCheckState {
  error?: string;
  returns?: ReturnOption[];
  /** Token of the return the shown check is for. */
  picked?: string;
  check?: BookingCheck;
}

// shortcut: per-process cache of SerpApi calls (saves quota); move to a shared KV for multi-instance deploys.
const bookingCache = new Map<string, { at: number; value: unknown }>();
// Leave a safety margin so an expiry-triggered refresh cannot reuse the quote it is replacing.
const BOOKING_CHECK_TTL_MS = Math.max(0, BOOKING_HANDOFF_TTL_MS - 5_000);

async function cachedSerp<T>(key: string, fn: () => Promise<T>): Promise<T | "limited"> {
  const hit = bookingCache.get(key);
  if (hit && Date.now() - hit.at < BOOKING_CHECK_TTL_MS) return hit.value as T;
  // Each uncached call spends one search from the monthly SerpApi quota.
  if (!(await bookingCheckAllowed())) return "limited";
  const value = await fn();
  bookingCache.set(key, { at: Date.now(), value });
  return value;
}

type ReturnSelection = Parameters<typeof checkSerpBooking>[2];
type Fare = BookingCheck["options"][number];
interface CheckoutSelection {
  deal: Deal;
  ret?: ReturnSelection;
  expiresAt: string;
  fare: Pick<Fare, "seller" | "fareBrand" | "price" | "terms" | "baggage">;
}

// The browser receives a signed selection, never the supplier token from the initial check.
function bindCheckout(check: BookingCheck, deal: Deal, ret?: ReturnSelection): BookingCheck {
  if (!check.options?.length) return check;
  return { ...check, options: check.options.map(option => {
    if (!option.handoffToken || !option.airline) return { ...option, handoffToken: undefined };
    const { seller, fareBrand, price, baggage, terms } = option;
    const selection: CheckoutSelection = { deal, ret, expiresAt: check.expiresAt, fare: { seller, fareBrand, price, baggage, terms } };
    return { ...option, handoffToken: signToken("checkout-selection", JSON.stringify(selection)) };
  }) };
}

function policyKey(lines: string[]) {
  const normalized = lines.map(line => line.trim().toLowerCase().replace(/\s+/g, " ")).filter(Boolean).sort();
  return normalized.length ? JSON.stringify(normalized) : undefined;
}

export type CheckoutResult = { error: string } | { changed: number; selection: string } | { handoff: string };

export async function refreshCheckout(token: string): Promise<CheckoutResult> {
  const payload = verifyToken("checkout-selection", token);
  const expired = { error: "This selection expired. Check the fare again." };
  if (!payload) return expired;
  const selection: CheckoutSelection = JSON.parse(payload);
  const { deal, fare, ret } = selection;
  const deadline = Date.parse(selection.expiresAt);
  if (!Number.isFinite(deadline) || Date.now() >= deadline) return expired;
  const baggage = policyKey(fare.baggage);
  const terms = policyKey(fare.terms);
  if (!fare.fareBrand?.trim() || !baggage || !terms) return { error: "The fare name, baggage or fare rules could not be confirmed." };
  if (!(await bookingCheckAllowed()))
    return { error: "The hourly booking check limit was reached. Try again later." };
  try {
    const fresh = await checkSerpBooking(deal, AbortSignal.timeout(25_000), ret);
    if (Date.now() >= deadline) return expired;
    const matches = fresh.options.filter(option => option.airline && option.handoffToken &&
      option.seller === fare.seller && option.fareBrand === fare.fareBrand &&
      policyKey(option.baggage) === baggage && policyKey(option.terms) === terms);
    if (matches.length !== 1 || !Number.isFinite(matches[0].price) || matches[0].price <= 0)
      return { error: "The airline could not confirm one matching fare with those policies. Check the options again." };
    const current = matches[0];
    if (current.price !== fare.price) {
      const updated = { ...selection, expiresAt: fresh.expiresAt, fare: { ...fare, price: current.price } };
      return { changed: current.price, selection: signToken("checkout-selection", JSON.stringify(updated)) };
    }
    return { handoff: current.handoffToken! };
  } catch (error) {
    return { error: bookingError(error) };
  }
}

export async function checkAirlineBooking(prev: BookingCheckState, formData: FormData): Promise<BookingCheckState> {
  const payload = verifyToken("deal", String(formData.get("token") ?? ""));
  if (!payload) return { error: "Run the search again to check this trip." };
  const deal: Deal = JSON.parse(payload);
  if (deal.provider !== "serpapi" || deal.dataKind !== "live") return { error: "This source does not support airline booking checks." };
  const quoteKey = createHash("sha256").update(payload).digest("hex");
  const limited = { returns: prev.returns, error: "You have used this hour's booking checks. Please wait before checking more." };
  const signal = AbortSignal.timeout(25_000);
  try {
    const picked = String(formData.get("ret") ?? "");
    if (picked) {
      const r = verifyToken("serp-return", picked);
      const ret = r && (JSON.parse(r) as { quoteKey: string; bookingToken: string; price: number; flights: string[]; segmentKeys?: string[] });
      if (!ret || ret.quoteKey !== quoteKey || !ret.segmentKeys?.length || !ret.segmentKeys.every(k => typeof k === "string" && k.length > 0)) return { returns: prev.returns, error: "Check the trip again to pick a return flight." };
      const check = await cachedSerp(JSON.stringify([quoteKey, ret.bookingToken, ret.segmentKeys]), () => checkSerpBooking(deal, signal, ret));
      return check === "limited" ? limited : { returns: prev.returns, picked, check: bindCheckout(check, deal, ret) };
    }
    if (deal.returnDate) {
      const choices = await cachedSerp(`${quoteKey}|returns`, () => listSerpReturns(deal, signal));
      if (choices === "limited") return limited;
      const returns = choices.map(({ bookingToken, ...c }) => ({
        ...c,
        token: signToken("serp-return", JSON.stringify({ quoteKey, bookingToken, price: c.price, segmentKeys: c.segments.map(s => s.segmentKey), flights: c.segments.map((s) => s.flight) })),
      }));
      return { returns };
    }
    const check = await cachedSerp(`${quoteKey}|oneway`, () => checkSerpBooking(deal, signal));
    return check === "limited" ? limited : { check: bindCheckout(check, deal) };
  } catch (error) {
    return { returns: prev.returns, error: bookingError(error) };
  }
}

export interface TwinCheckState {
  error?: string;
  check?: BookingCheck;
}

/**
 * Checks the exact itinerary the traveller already checked, in the comparison market: finds the same
 * return among that market's fresh returns, then gets its booking options (at most 2 supplier requests,
 * cached and rate-limited like the primary check). checkSerpBooking re-verifies every flight.
 */
export async function checkTwinBooking(_prev: TwinCheckState, formData: FormData): Promise<TwinCheckState> {
  const a = verifyToken("deal", String(formData.get("token") ?? ""));
  const b = verifyToken("deal", String(formData.get("twin") ?? ""));
  if (!a || !b) return { error: "Run the search again to compare markets." };
  const primary: Deal = JSON.parse(a);
  const twin: Deal = JSON.parse(b);
  if (!primary.segmentKeys?.length || primary.segmentKeys.some(k => !k) || JSON.stringify(primary.segmentKeys) !== JSON.stringify(twin.segmentKeys) ||
      twin.provider !== "serpapi" || twin.dataKind !== "live" || twin.market === primary.market || itineraryKey(twin) !== itineraryKey(primary))
    return { error: "These fares are not the same trip in two markets." };
  const quoteKey = createHash("sha256").update(b).digest("hex");
  const signal = AbortSignal.timeout(25_000);
  const limited = { error: "You have used this hour's booking checks. Please wait before checking more." };
  try {
    let ret: { bookingToken: string; price: number; flights: string[]; segmentKeys?: string[] } | undefined;
    if (twin.returnDate) {
      // The client sends every flight it checked; the outbound part must be this twin's outbound.
      const all = String(formData.get("flights") ?? "").split(",").filter(Boolean);
      const outbound = twin.flightNumbers ?? [];
      if (all.slice(0, outbound.length).join() !== outbound.join()) return { error: "These fares are not the same trip in two markets." };
      const flights = all.slice(outbound.length);
      const signedReturn = verifyToken("serp-return", String(formData.get("ret") ?? ""));
      const selected = signedReturn && JSON.parse(signedReturn);
      if (!selected || selected.quoteKey !== createHash("sha256").update(a).digest("hex") ||
          !Array.isArray(selected.segmentKeys) || !selected.segmentKeys.length || !selected.segmentKeys.every((k: unknown) => typeof k === "string" && k.length > 0))
        return { error: "Check the trip again to pick a return flight." };
      const choices = await cachedSerp(`${quoteKey}|returns`, () => listSerpReturns(twin, signal));
      if (choices === "limited") return limited;
      const match = choices.find((c) => c.segments.map((s) => s.flight).join() === flights.join() && JSON.stringify(c.segments.map(s => s.segmentKey)) === JSON.stringify(selected.segmentKeys));
      if (!flights.length || !match) return { error: `The ${MARKET_LABELS[twin.market ?? "us"]} market doesn't sell your picked return with this outbound right now.` };
      ret = { bookingToken: match.bookingToken, price: match.price, flights, segmentKeys: selected.segmentKeys };
    }
    const check = await cachedSerp(ret ? JSON.stringify([quoteKey, ret.bookingToken, ret.segmentKeys]) : `${quoteKey}|oneway`, () => checkSerpBooking(twin, signal, ret));
    return check === "limited" ? limited : { check: bindCheckout(check, twin, ret) };
  } catch (error) {
    return { error: bookingError(error) };
  }
}

function bookingError(error: unknown): string {
  if (error instanceof ProviderError) {
    if (error.kind === "rate_limited") return "The flight data quota is used up or busy. Try again later.";
    if (error.kind === "auth") return "Airline booking checks are temporarily unavailable.";
    if (error.kind === "timeout") return "The booking check took too long. Try again.";
    if (error.kind === "unavailable") return `${error.message}. Search again for current options.`;
    if (error.kind === "bad_request") return `${error.message}.`;
  }
  console.error("[booking-check]", error);
  return "This trip could not be checked. Search again for current options.";
}

export interface SplitCheckState {
  error?: string;
  result?: SplitResult;
  /** Exact one-way searches for each leg, where the airline booking check is available. */
  links?: [string, string];
}

/**
 * Prices a round trip as two one-way tickets on the same airports and dates (2 SerpApi searches,
 * shared with the 5-minute search cache). The result is a comparison of search totals, not a checked fare.
 */
export async function checkSplitTickets(_prev: SplitCheckState, formData: FormData): Promise<SplitCheckState> {
  const payload = verifyToken("deal", String(formData.get("token") ?? ""));
  if (!payload) return { error: "Run the search again to compare one-way tickets." };
  const deal: Deal = JSON.parse(payload);
  const inputs = deal.provider === "serpapi" && deal.dataKind === "live" ? oneWayInputs(deal) : null;
  if (!inputs) return { error: "One-way comparison needs a live round-trip fare." };
  if (!(await limitVisitor("split-check", 6, 60 * 60_000)).ok) return { error: "You have used this hour's one-way comparisons. Please wait before trying again." };
  try {
    const [outs, backs] = await Promise.all(inputs.map((i) => runSearch(i, [serpapiProvider])));
    const failed = [outs, backs].flatMap((o) => o.coverage).find((c) => c.status === "failed");
    if (failed && (!outs.deals.length || !backs.deals.length)) return { error: failed.reason ?? "Google Flights could not price the one-way legs right now." };
    return { result: compareSplit(deal, outs.deals, backs.deals), links: [`/search?${searchToParams(inputs[0])}`, `/search?${searchToParams(inputs[1])}`] };
  } catch (error) {
    return { error: bookingError(error) };
  }
}

export interface DateCheckResult {
  obs: Record<string, Observation>;
  /** Cells whose search failed (quota, timeout): still unchecked, not "no flights". */
  failed: string[];
  error?: string;
}

/**
 * Prices up to DATE_CHECK_BATCH alternative date pairs for an exact-date search, one normal (cached) search each.
 * Cells already observed are skipped, so a repeat click never spends twice. Daily/monthly provider budgets still apply.
 */
export async function checkDateCells(query: string, cells: { depart: string; ret?: string }[]): Promise<DateCheckResult> {
  const raw = Object.fromEntries(new URLSearchParams(String(query)));
  const base = parseSearch(raw, new Date(), airports);
  if (!base.ok || base.value.dateMode !== "exact" || base.value.destinations.length !== 1 || base.value.destinations[0] === "ANY")
    return { obs: {}, failed: [], error: "Date comparison needs an exact-date search to one destination." };
  const orig = base.value;
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const within = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) <= MAX_FLEX * 86_400_000;
  const wanted = (Array.isArray(cells) ? cells : [])
    .filter((c) => c && typeof c.depart === "string" && iso.test(c.depart) && within(c.depart, orig.departDate!) && (orig.returnDate ? typeof c.ret === "string" && iso.test(c.ret) && within(c.ret, orig.returnDate) : c.ret == null))
    .slice(0, DATE_CHECK_BATCH);
  const out: DateCheckResult = { obs: {}, failed: [] };
  const todo = wanted.filter((c) => {
    const o = getObservation(obsKey(orig, c.depart, c.ret));
    if (o) out.obs[cellKey(c)] = o;
    return !o;
  });
  if (!todo.length) return out;
  // Per visitor (signed-in user id when available), plus a site-wide ceiling so no single caller can drain the shared provider budget.
  if (!(await limitVisitor("date-check", 6, 60 * 60_000)).ok) return { ...out, error: "You have used this hour's date checks. Please wait before checking more dates." };
  if (!(await rateLimit("date-check:all", 30, 60 * 60_000, { failClosed: true })).ok) return { ...out, error: "Date checks are busy right now. Please try again later." };
  // Validate each pair with the normal search rules (past dates, return after departure, booking horizon).
  const inputs = todo.flatMap((c) => {
    const p = parseSearch({ ...raw, depart: c.depart, return: c.ret ?? "" }, new Date(), airports);
    if (!p.ok) out.failed.push(cellKey(c)); // e.g. beyond the booking horizon: reported, never retried silently
    return p.ok ? [{ c, input: p.value }] : [];
  });
  // Two at a time: fast enough, and a quota error stops the rest instead of failing four at once.
  for (let i = 0; i < inputs.length; i += 2) {
    const batch = inputs.slice(i, i + 2);
    const results = await Promise.allSettled(batch.map(({ input }) => runSearch(input)));
    let quota = false;
    results.forEach((r, j) => {
      const { c, input } = batch[j];
      const o = r.status === "fulfilled" ? getObservation(obsKey(input, c.depart, c.ret)) : undefined;
      if (o) out.obs[cellKey(c)] = o;
      else {
        out.failed.push(cellKey(c));
        if (r.status === "fulfilled" && r.value.coverage.some((s) => s.status === "failed" && /quota|budget|limit/i.test(s.reason ?? ""))) quota = true;
      }
    });
    if (quota) {
      out.error = "The flight search budget is used up for now, so the remaining dates were not checked.";
      break;
    }
  }
  return out;
}
