import Link from "next/link";
import { signOut } from "@/app/actions";
import { getSession } from "@/lib/auth/session";
import { isDemoAuth } from "@/lib/env";
import { providerStatus } from "@/lib/providers";
import { btn } from "./ui";

export async function SiteHeader() {
  const session = await getSession();
  return (
    <header className="sticky top-0 z-20 border-b border-line/70 bg-canvas/85 backdrop-blur">
      {isDemoAuth() && (
        <p className="bg-ink px-4 py-1.5 text-center text-xs text-canvas">
          {providerStatus().some((p) => p.configured)
            ? "Demo accounts: sign-in and saved items reset when the server restarts. "
            : "Demo mode: sample fares and demo accounts. "}
          <Link href="/privacy#setup" className="underline">Setup</Link>
        </p>
      )}
      <nav aria-label="Main" className="mx-auto flex max-w-6xl items-center gap-0.5 px-4 py-2">
        <Link href="/" className="mr-auto flex min-h-11 items-center gap-2 whitespace-nowrap text-base font-bold tracking-tight">
          <span aria-hidden className="grid size-8 place-items-center rounded-xl bg-accent text-lg leading-none text-white shadow-sm shadow-accent/30">✈</span>
          Flight Hunter
        </Link>
        <Link href="/public-deals" className={`${btn.ghost} max-sm:hidden`}>
          Deal feed
        </Link>
        <Link href="/saved" className={btn.ghost}>
          Saved
        </Link>
        <Link href="/groups" className={btn.ghost}>
          Groups
        </Link>
        {session ? (
          <form action={signOut}>
            <button className={btn.ghost} title={`Signed in as ${session.user.displayName}`}>
              Sign out<span className="sr-only"> {session.user.displayName}</span>
            </button>
          </form>
        ) : (
          <Link href="/login" className={`${btn.secondary} ml-1`}>
            Sign in
          </Link>
        )}
      </nav>
    </header>
  );
}
