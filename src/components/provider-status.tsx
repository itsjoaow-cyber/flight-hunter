import Link from "next/link";
import { providerStatus } from "@/lib/providers";
import { Notice } from "./ui";

/** Friendly setup state: tells people exactly where results come from. */
export function ProviderStatus() {
  const status = providerStatus();
  const on = status.filter((p) => p.configured);
  if (!on.length)
    return (
      <Notice tone="warning">
        <strong>No flight-data provider is configured,</strong> so searches return clearly labelled <em>sample</em> fares. Add a Duffel or Travelpayouts key to get real
        prices. <Link href="/privacy#setup" className="underline">How to set it up</Link>
      </Notice>
    );
  return (
    <p className="text-xs text-zinc-500">
      Searching with {on.map((p) => `${p.name} (${p.kind === "live" ? "live offers" : "cached prices"})`).join(" and ")}.
    </p>
  );
}
