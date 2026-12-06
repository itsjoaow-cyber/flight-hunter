import Link from "next/link";
import type { ReactNode } from "react";

const base = "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60";

export const btn = {
  // Concept C primary CTA: white pill with midnight text (about 18:1). Cyan stays for focus and selection.
  primary: `${base} min-h-11 bg-cta px-5 py-2.5 text-on-cta shadow-md shadow-black/30 hover:bg-accent-strong`,
  secondary: `${base} min-h-11 border border-line bg-surface px-4 py-2 font-medium text-ink hover:border-muted/50 hover:bg-soft`,
  ghost: `${base} min-h-11 px-2.5 py-2 font-medium text-muted hover:bg-soft hover:text-ink sm:px-3`,
  danger: `${base} min-h-11 px-3 py-2 font-medium text-danger hover:bg-red-950`,
};

export const input =
  "w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-base text-ink sm:text-sm placeholder:text-muted/70 transition-colors hover:border-muted/50 focus:border-accent focus:outline-none aria-[invalid=true]:border-red-500";

/** Small uppercase field label used across forms. */
export const fieldLabel = "mb-1 block text-xs font-semibold uppercase tracking-wide text-muted";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-5 ${className}`}>{children}</div>;
}

const tones = {
  neutral: "bg-soft text-muted",
  accent: "bg-accent-soft text-accent-strong",
  green: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  amber: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
  blue: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  red: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  // Concept C warm accent: only for verified savings (annotateNotable). Never for status or promotion.
  saving: "border border-saving-line bg-saving-soft text-saving",
};
export function Badge({ children, tone = "neutral", title }: { children: ReactNode; tone?: keyof typeof tones; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: { href: string; label: string } }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface/50 px-6 py-12 text-center">
      <p aria-hidden className="text-3xl">🧭</p>
      <p className="mt-2 font-semibold">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-md text-sm text-muted">{children}</div>}
      {action && (
        <Link href={action.href} className={`${btn.secondary} mt-4`}>
          {action.label}
        </Link>
      )}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warning" | "error"; children: ReactNode }) {
  const cls = {
    info: "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-200",
    warning: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
    error: "border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${cls}`}>
      {children}
    </div>
  );
}
