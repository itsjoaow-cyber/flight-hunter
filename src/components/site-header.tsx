import Link from "next/link";
import { signOut } from "@/app/actions";
import { getSession } from "@/lib/auth/session";
import { isDemoAuth } from "@/lib/env";
import { providerStatus } from "@/lib/providers";
import { Icon, type IconName } from "./icons";
import { Logo } from "./logo";
import { DesktopNav } from "./desktop-nav";
import { MobileTabBar } from "./mobile-tab-bar";
import { btn } from "./ui";

// Only sections that exist today. Hotels, cars and alerts join the nav when they are real.
type NavItem = { href: string; label: string; short?: string; icon: IconName };
const NAV: NavItem[] = [
  { href: "/", label: "Flights", icon: "plane" },
  { href: "/surprise", label: "Surprise", icon: "globe" },
  { href: "/public-deals", label: "Deals", icon: "tag" },
  { href: "/groups", label: "Group trips", short: "Groups", icon: "users" },
  { href: "/saved", label: "Saved", icon: "bookmark" },
];

export async function SiteHeader() {
  const session = await getSession();
  // Never let the badge break every page (e.g. before the price-tracking migration is applied).
  const unread = session ? (await session.store.listNotifications().catch(() => [])).filter((n) => !n.readAt).length : 0;
  const count = (n: NavItem, cls: string) =>
    n.href === "/saved" && unread > 0 ? (
      <span className={`rounded-full bg-accent px-1.5 text-[10px] font-bold leading-4 text-on-accent ${cls}`}>
        {unread}
        <span className="sr-only"> unread price {unread === 1 ? "alert" : "alerts"}</span>
      </span>
    ) : null;
  return (
    <>
      <header className="site-header sticky top-0 z-20 border-b border-line/60 bg-canvas/80 backdrop-blur-md">
        {isDemoAuth() && (
          <p className="bg-soft px-4 py-1.5 text-center text-xs text-muted">
            {providerStatus().some((p) => p.configured)
              ? "Demo accounts: sign-in and saved items reset when the server restarts. "
              : "Demo mode: sample fares and demo accounts. "}
            <Link href="/privacy#setup" className="relative text-ink underline after:absolute after:-inset-x-2 after:-inset-y-4 after:content-['']">Setup</Link>
          </p>
        )}
        <nav aria-label="Main" className="mx-auto flex max-w-6xl items-center gap-1 px-4 py-2 xl:grid xl:w-[min(85rem,calc(100vw-5rem))] xl:max-w-none xl:grid-cols-[1fr_auto_1fr] xl:gap-4 xl:px-0 xl:pb-3 xl:pt-6">
          <Link href="/" className="mr-auto flex min-h-11 items-center xl:mr-0 xl:justify-self-start">
            <Logo className="h-9 w-auto sm:h-10 xl:h-[2.875rem]" />
          </Link>
          <DesktopNav items={NAV.map((n) => ({ href: n.href, label: n.label, extra: count(n, "") }))} />
          {/* Concept C header actions (Figma 2:2): notifications bell (xl) and the sign-in pill. */}
          <div className="flex items-center gap-2.5 xl:justify-self-end">
            <Link href="/saved#nt" className="relative hidden size-11 items-center justify-center rounded-full border border-line/70 bg-surface/60 text-ink transition-colors hover:border-accent/60 xl:inline-flex">
              <Icon name="bell" className="size-5" />
              <span className="sr-only">Notifications{unread > 0 ? `: ${unread} unread price ${unread === 1 ? "alert" : "alerts"}` : ""}</span>
              {unread > 0 && <span aria-hidden className="absolute right-2.5 top-2.5 size-2 rounded-full bg-accent" />}
            </Link>
            {session ? (
              <form action={signOut}>
                <button className={`${btn.ghost} xl:border xl:border-line/70 xl:bg-surface/60 xl:px-5 xl:text-ink`} title={`Signed in as ${session.user.displayName}`}>
                  Sign out<span className="sr-only"> {session.user.displayName}</span>
                </button>
              </form>
            ) : (
              <Link href="/login" className={`${btn.secondary} ml-1 bg-transparent xl:ml-0 xl:border-line/70 xl:bg-surface/60 xl:px-5 xl:text-[0.9375rem] xl:font-medium`}>
                <Icon name="user" className="size-4" /> Sign in
              </Link>
            )}
          </div>
        </nav>
      </header>
      {/* Floating app-style tab bar on phones (client component marks the active route). */}
      <MobileTabBar items={NAV.map((n) => ({ href: n.href, icon: n.icon, label: n.short ?? n.label, badge: n.href === "/saved" ? unread : 0 }))} />
    </>
  );
}
