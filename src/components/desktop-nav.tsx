"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { isActive } from "./mobile-tab-bar";
import { btn } from "./ui";

export type DesktopNavItem = { href: string; label: string; extra?: ReactNode };

/**
 * Header section links (md and up). Below xl they are the existing ghost buttons; from xl they become the
 * Concept C pill navigation (Figma 2:2): one rounded group, active section as a white pill.
 */
export function DesktopNav({ items }: { items: DesktopNavItem[] }) {
  const pathname = usePathname();
  return (
    <ul className="flex items-center gap-1 max-md:hidden xl:justify-self-center xl:gap-0.5 xl:rounded-full xl:border xl:border-line/70 xl:bg-surface/60 xl:p-1 xl:backdrop-blur-md">
      {items.map((n) => {
        const active = isActive(pathname, n.href);
        return (
          <li key={n.href}>
            <Link
              href={n.href}
              aria-current={active ? "page" : undefined}
              className={`${btn.ghost} xl:min-h-9 xl:px-[1.125rem] xl:py-0 xl:text-[0.9375rem] xl:font-normal ${
                active ? "xl:bg-ink xl:font-medium xl:text-canvas xl:hover:bg-ink xl:hover:text-canvas" : "xl:text-ink/80"
              }`}
            >
              {n.label}
              {n.extra}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
