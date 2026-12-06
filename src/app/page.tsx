import Link from "next/link";
import { ProviderStatus } from "@/components/provider-status";
import { SearchForm } from "@/components/search-form";
import { Icon, type IconName } from "@/components/icons";
import { Logo, PLANE_PATH } from "@/components/logo";
import Image from "next/image";
import heroPhoto from "@/assets/paris-night.jpg";
import { Card } from "@/components/ui";
import { getSession } from "@/lib/auth/session";
import { providerStatus } from "@/lib/providers";
import { describeSearch, searchToParams } from "@/lib/search/schema";

const plus = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

const IDEAS = [
  { label: "NYC → Aruba, long weekend", q: { origin: "NYC", to: "AUA", dateMode: "flexible", from: plus(30), until: plus(90), tripMin: "3", tripMax: "4", adults: "2", currency: "USD" } },
  { label: "NYC → Lisbon, one week", q: { origin: "NYC", to: "LIS", dateMode: "flexible", from: plus(30), until: plus(90), tripMin: "6", tripMax: "8", adults: "1", currency: "USD" } },
  { label: "NYC → Reykjavík weekend", q: { origin: "NYC", to: "KEF", dateMode: "flexible", from: plus(30), until: plus(75), tripMin: "3", tripMax: "4", adults: "1", currency: "USD" } },
];
// Only claims backed by shipped features; "live" ones need the airline-direct source configured.
const FEATURES: { icon: IconName; title: string; text: string; live?: boolean }[] = [
  { icon: "shield", title: "Book direct", text: "Check a fare, then continue to the airline's checkout with your exact flights picked.", live: true },
  { icon: "tag", title: "Honest prices", text: "Every fare shows its source, when it was checked, and whether it is live, cached or sample." },
  { icon: "globe", title: "Compare markets", text: "Price the same trip in a second country's market and see whether anything really differs." },
  { icon: "calendar", title: "Flexible dates", text: "Search a window of up to 62 days with the trip length you want." },
];

export default async function Home() {
  const session = await getSession();
  // Only claim airline-direct handoffs when the source that provides them is configured.
  const direct = providerStatus().some((p) => p.id === "serpapi" && p.configured);
  const [groups, searches] = session ? await Promise.all([session.store.listGroups(), session.store.listSearches()]) : [[], []];

  return (
    <div className="grid gap-10">
      <section className="hero-bleed relative -mt-6 overflow-hidden sm:-mt-10">
        {/* Photo by Kiarash Mansouri (Unsplash License). On desktop it is wider than the screen so the tower sits right of the search panel. */}
        <div aria-hidden className="absolute inset-y-0 left-0 w-full lg:-left-[5%] lg:w-[155%]">
          <Image src={heroPhoto} alt="" fill fetchPriority="high" loading="eager" placeholder="blur" sizes="(min-width: 1024px) 155vw, 100vw" className="object-cover object-[50%_35%]" />
        </div>
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgb(2_11_25/.4)_0%,rgb(2_11_25/0)_30%,rgb(2_11_25/.2)_70%,var(--canvas)_100%)]" />
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_18%,rgb(2_11_25/.4),transparent_50%)]" />
        <svg aria-hidden viewBox="0 0 1440 400" preserveAspectRatio="none" className="absolute inset-x-0 top-24 h-64 w-full max-md:hidden">
          <path d="M-20 330C300 120 700 60 1180 110" fill="none" stroke="#00bfff" strokeWidth="2.5" strokeDasharray="8 10" opacity=".7" vectorEffect="non-scaling-stroke" />
        </svg>
        <svg aria-hidden viewBox="0 0 24 24" className="absolute right-[12%] top-28 size-12 rotate-[-12deg] text-accent brand-glow max-md:hidden">
          <path d={PLANE_PATH} fill="currentColor" />
        </svg>
        <p className="absolute bottom-2 right-3 text-[11px] text-muted/80">Photo: Kiarash Mansouri / Unsplash</p>
        <div className="relative mx-auto grid max-w-6xl justify-items-center gap-6 px-4 pb-14 pt-10 text-center sm:pt-16">
          <h1 className="w-full max-w-xl">
            <Logo className="brand-glow mx-auto h-auto w-full max-w-[34rem]" tagline />
            <span className="sr-only">: travel without limits</span>
          </h1>
          <p className="-mt-2 text-xl font-medium italic tracking-tight sm:text-3xl">
            Hunt <span className="text-accent">smarter.</span> Fly <span className="text-accent">cheaper.</span> Live <span className="text-accent">more.</span>
          </p>
          {direct && (
            <p className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent-soft/70 px-3 py-1 text-xs font-semibold text-accent-strong">
              <span aria-hidden className="size-1.5 rounded-full bg-success" /> Live prices · book direct with the airline
            </p>
          )}
          <div className="glass w-full rounded-3xl p-4 text-left sm:p-6">
            <h2 className="sr-only">Search flights</h2>
            <SearchForm />
            <div className="mt-4 border-t border-line pt-3">
              <ProviderStatus />
            </div>
          </div>
        </div>
      </section>

      <Link prefetch={false} href="/surprise" className="group glass relative grid gap-3 overflow-hidden rounded-3xl p-5 transition-colors hover:border-accent sm:grid-cols-[1fr_auto] sm:items-center sm:p-7">
        <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_90%_50%,rgb(0_191_255/.22),transparent_55%)]" />
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-strong">Don&apos;t know where to go?</p>
          <h2 className="mt-1 font-display text-3xl font-bold italic tracking-tight">Surprise me.</h2>
          <p className="text-muted">Anywhere in the world. Let the price decide.</p>
        </div>
        <span className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-accent px-6 font-semibold text-on-accent shadow-md shadow-accent/25 group-hover:brightness-110">
          <Icon name="globe" className="size-5" /> Hunt the world
        </span>
      </Link>

      <Link prefetch={false} href="/weekends" className="group glass -mt-6 grid gap-3 rounded-3xl p-5 transition-colors hover:border-accent sm:grid-cols-[1fr_auto] sm:items-center sm:p-7">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-strong">Weekend Hunter</p>
          <h2 className="mt-1 font-display text-2xl font-bold italic tracking-tight">More trip, fewer days off.</h2>
          <p className="text-muted">Upcoming U.S. federal-holiday long weekends and the next few weekends, with the dates that stretch each one furthest.</p>
        </div>
        <span className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-accent/50 px-6 font-semibold text-accent-strong group-hover:bg-accent-soft">
          <Icon name="calendar" className="size-5" /> Plan my weekends
        </span>
      </Link>

      <section aria-label="What NIP Hunter does" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-line">
        {FEATURES.filter((x) => direct || !x.live).map((x) => (
          <div key={x.title} className="grid justify-items-center gap-1 px-4 text-center">
            <Icon name={x.icon} className="size-8 text-accent" />
            <h2 className="mt-1 font-semibold">{x.title}</h2>
            <p className="text-sm text-muted">{x.text}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-3">
        <h2 className="text-xl font-bold">Trip ideas</h2>
        <ul className="chip-row -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0" aria-label="Search ideas">
          {IDEAS.map((i) => (
            <li key={i.label} className="shrink-0">
              <Link prefetch={false} href={`/search?${new URLSearchParams(i.q)}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium transition-colors hover:border-accent hover:text-accent-strong">
                <Icon name="plane" className="size-4 text-accent" /> {i.label}
              </Link>
            </li>
          ))}
          <li className="shrink-0">
            <Link href="/public-deals" className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold text-accent-strong hover:underline">
              Browse the deal feed <span aria-hidden>→</span>
            </Link>
          </li>
        </ul>
      </section>

      {session ? (
        <section className="grid gap-4 md:grid-cols-2">
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Your groups</h2>
              <Link href="/groups" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline">
                Manage
              </Link>
            </div>
            {groups.length ? (
              <ul className="mt-3 divide-y divide-line">
                {groups.slice(0, 4).map((g) => (
                  <li key={g.id}>
                    <Link href={`/groups/${g.id}`} className="flex min-h-11 items-center justify-between py-2 hover:text-accent-strong">
                      <span className="font-medium">{g.name}</span>
                      <span className="text-xs text-muted">
                        {g.memberCount} members · {g.myRole}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">
                Create a group to shortlist and vote on trips together. <Link href="/groups" className="underline">Start one</Link>
              </p>
            )}
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Saved searches</h2>
              <Link href="/saved" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline">
                All saved
              </Link>
            </div>
            {searches.length ? (
              <ul className="mt-3 divide-y divide-line">
                {searches.slice(0, 4).map((s) => (
                  <li key={s.id}>
                    <Link prefetch={false} href={`/search?${searchToParams(s.params)}`} className="block min-h-11 py-2 hover:text-accent-strong">
                      <span className="font-medium">{s.name}</span>
                      <span className="block truncate text-xs text-muted">{describeSearch(s.params)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">Run a search and hit “Save search” to re-run it in one tap.</p>
            )}
          </Card>
        </section>
      ) : null}
    </div>
  );
}
