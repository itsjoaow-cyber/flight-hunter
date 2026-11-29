import Link from "next/link";
import { signOut } from "@/app/actions";
import { getSession } from "@/lib/auth/session";
import { isDemoAuth } from "@/lib/env";
import { providerStatus } from "@/lib/providers";
import { btn } from "./ui";

export async function SiteHeader() {
  const session = await getSession();
  return (
    <header className="sticky top-0 z-20 border-b border-zinc-200/70 bg-stone-50/85 backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-950/85">
      {isDemoAuth() && (
        <p className="bg-zinc-900 px-4 py-1.5 text-center text-xs text-zinc-200 dark:bg-zinc-800">
          {providerStatus().some((p) => p.configured)
            ? "Demo accounts: sign-in and saved items are stored in memory and reset on restart. "
            : "Demo mode: sample data and demo accounts. "}
          <Link href="/privacy#setup" className="underline">Setup</Link>
        </p>
      )}
      <nav aria-label="Main" className="mx-auto flex max-w-6xl items-center gap-1 px-4 py-2">
        <Link href="/" className="mr-auto flex items-center gap-2 whitespace-nowrap text-base font-bold tracking-tight">
          <span aria-hidden className="grid size-8 place-items-center rounded-xl bg-accent text-white">✈</span>
          Flight Hunter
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
          <Link href="/login" className={btn.secondary}>
            Sign in
          </Link>
        )}
      </nav>
    </header>
  );
}
