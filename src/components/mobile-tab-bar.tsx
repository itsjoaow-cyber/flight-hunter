"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";

export type TabItem = { href: string; label: string; icon: IconName; badge?: number };

export const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

/** Concept C floating bottom navigation for phones: inset pill, safe-area aware, 44px+ targets. */
export function MobileTabBar({ items }: { items: TabItem[] }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Sections"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden"
    >
      <ul className="pointer-events-auto mx-auto grid max-w-md grid-cols-5 gap-0.5 rounded-3xl border border-line/80 bg-surface/95 p-1 shadow-[0_8px_30px_rgba(0,0,0,0.5)] backdrop-blur-md">
        {items.map((n) => {
          const active = isActive(pathname, n.href);
          return (
            <li key={n.href} className="min-w-0">
              <Link
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-12 min-w-11 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 text-[11px] font-medium leading-tight ${
                  active ? "bg-accent font-semibold text-on-accent" : "text-muted hover:text-accent-strong"
                }`}
              >
                <Icon name={n.icon} className="size-5" />
                <span className="max-w-full truncate">{n.label}</span>
                {n.badge ? (
                  <span className="absolute left-1/2 top-1 ml-2 rounded-full bg-accent px-1.5 text-[10px] font-bold leading-4 text-on-accent">
                    {n.badge}
                    <span className="sr-only"> unread price {n.badge === 1 ? "alert" : "alerts"}</span>
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
