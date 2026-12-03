import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui";
import { providerStatus } from "@/lib/providers";
import { isDemoAuth, isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Privacy & security" };

export default function PrivacyPage() {
  const providers = providerStatus();
  return (
    <div className="mx-auto grid max-w-3xl gap-6 text-sm leading-relaxed">
      <PageHeader title="Privacy & security" subtitle="What we store, who can see it, and where the security boundary really is." />

      <Card>
        <h2 className="text-base font-semibold">What we store</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Your email (for sign-in) and a display name. No passwords: sign-in uses one-time email links.</li>
          <li>Searches, fares, price alerts and votes you choose to save.</li>
          <li>Group membership and roles. No payment details, passport data or tracking cookies.</li>
        </ul>
      </Card>

      <Card>
        <h2 className="text-base font-semibold">Who can see what</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Private saves and alerts are visible only to you.</li>
          <li>Items you share to a group are visible to that group&apos;s current members only.</li>
          <li>This is enforced in the database with row-level security <em>and</em> checked again on the server for every request. Changing an ID in a URL won&apos;t reveal someone else&apos;s data.</li>
        </ul>
      </Card>

      <Card>
        <h2 className="text-base font-semibold">Encryption: the honest version</h2>
        <p className="mt-2">
          NIP Hunter is <strong>not end-to-end encrypted</strong>. Our server has to read your search to query flight providers, and group data is stored so members can see it.
          Data is encrypted in transit (HTTPS) and at rest by our hosting and database providers, and access is restricted by authentication, row-level security, and server-side
          checks. API keys for flight providers stay on the server and are never sent to your browser.
        </p>
      </Card>

      <Card>
        <h2 className="text-base font-semibold">Flight prices</h2>
        <p className="mt-2">
          We show fares from official provider APIs only, labelled as <em>live</em> (supplier offer), <em>cached</em> (seen earlier), <em>sandbox</em> or <em>sample</em> data.
          We don&apos;t sell tickets. Prices change constantly, so always confirm on the airline or booking site.
        </p>
      </Card>

      <Card>
        <h2 id="setup" className="scroll-mt-24 text-base font-semibold">
          Setup status
        </h2>
        <ul className="mt-2 space-y-1">
          <li>Accounts &amp; database: {isSupabaseConfigured() ? "Supabase configured" : isDemoAuth() ? "demo mode (in-memory, resets on restart)" : "not configured (sign-in unavailable)"}</li>
          {providers.map((p) => (
            <li key={p.id}>
              {p.name}: {p.configured ? "configured" : "not configured"}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-muted">
          Server admins: see <code>.env.example</code> for <code>SERPAPI_API_KEY</code>, <code>DUFFEL_ACCESS_TOKEN</code>, <code>TRAVELPAYOUTS_TOKEN</code> and the Supabase variables.
        </p>
      </Card>
    </div>
  );
}
