import Link from "next/link";
import { signOut } from "@/app/actions";
import { getSession } from "@/lib/auth/session";
import { isDemoAuth } from "@/lib/env";
import { providerStatus } from "@/lib/providers";
import { Icon, type IconName } from "./icons";
import { Logo } from "./logo";
import { btn } from "./ui";

// Only sections that exist today. Hotels, cars and alerts join the nav when they are real.
const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Flights", icon: "plane" },
  { href: "/public-deals", label: "Deals", icon: "tag" },
  { href: "/groups", label: "Group Trips", icon: "users" },
  { href: "/saved", label: "Saved", icon: "bookmark" },
];

export async function SiteHeader() {
  const session = await getSession();
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line/60 bg-canvas/80 backdrop-blur-md">
        {isDemoAuth() && (
          <p className="bg-soft px-4 py-1.5 text-center text-xs text-muted">
            {providerStatus().some((p) => p.configured)
              ? "Demo accounts: sign-in and saved items reset when the server restarts. "
              : "Demo mode: sample fares and demo accounts. "}
            <Link href="/privacy#setup" className="text-ink underline">Setup</Link>
          </p>
        )}
        <nav aria-label="Main" className="mx-auto flex max-w-6xl items-center gap-1 px-4 py-2">
          <Link href="/" className="mr-auto flex min-h-11 items-center" aria-label="NIP Hunter home">
            <Logo className="h-9 w-auto sm:h-10" />
          </Link>
          <ul className="flex items-center gap-1 max-md:hidden">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className={btn.ghost}>{n.label}</Link>
              </li>
            ))}
          </ul>
          {session ? (
            <form action={signOut}>
              <button className={btn.ghost} title={`Signed in as ${session.user.displayName}`}>
                Sign out<span className="sr-only"> {session.user.displayName}</span>
              </button>
            </form>
          ) : (
            <Link href="/login" className={`${btn.secondary} ml-1 bg-transparent`}>
              <Icon name="user" className="size-4" /> Sign in
            </Link>
          )}
        </nav>
      </header>
      {/* App-style tab bar on phones. */}
      <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-30 border-t border-line/70 bg-canvas/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        <ul className="grid grid-cols-4">
          {NAV.map((n) => (
            <li key={n.href}>
              <Link href={n.href} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted hover:text-accent-strong">
                <Icon name={n.icon} className="size-5" />
                {n.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
