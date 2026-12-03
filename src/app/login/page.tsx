import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signInDemo, signInWithEmail } from "@/app/actions";
import { ActionForm, Submit } from "@/components/action-form";
import { Card, Notice, input } from "@/components/ui";
import { getSession } from "@/lib/auth/session";
import { safeNext } from "@/lib/auth/safe-next";
import { isAuthUnavailable, isDemoAuth } from "@/lib/env";
import { DEMO_PERSONAS } from "@/lib/store/demo-db";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next: rawNext, error } = await searchParams;
  const next = safeNext(rawNext);
  if (await getSession()) redirect(next);

  return (
    <div className="mx-auto grid max-w-md gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
      {error && <Notice tone="error">That sign-in link is invalid or has expired. Request a new one.</Notice>}
      {isAuthUnavailable() ? (
        <Notice tone="warning">Sign-in isn&apos;t available on this server yet. You can still search flights without an account.</Notice>
      ) : isDemoAuth() ? (
        <>
          <Notice>
            Demo mode: pick a demo account. Switch accounts (sign out, then pick another) to see how private and group data stay separated.
          </Notice>
          <ul className="grid gap-2">
            {DEMO_PERSONAS.map((p) => (
              <li key={p.id}>
                <form action={signInDemo}>
                  <input type="hidden" name="persona" value={p.id} />
                  <input type="hidden" name="next" value={next} />
                  <button className="flex min-h-14 w-full items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-left transition-colors hover:border-accent">
                    <span>
                      <span className="block font-medium">{p.displayName}</span>
                      <span className="block text-xs text-muted">{p.blurb}</span>
                    </span>
                    <span aria-hidden>→</span>
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Card>
          <ActionForm action={signInWithEmail} hidden={{ next }} className="grid gap-3">
            <label htmlFor="email" className="text-sm font-medium">
              Email
            </label>
            <input id="email" name="email" type="email" autoComplete="email" required className={input} />
            <Submit>Email me a sign-in link</Submit>
            <p className="text-xs text-muted">No password needed. We only store your email and a display name.</p>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
