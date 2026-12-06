"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Same breakpoint as Tailwind `xl`, where the Concept C three-panel shell starts. */
export const DESKTOP_SHELL_QUERY = "(min-width: 80rem)";

/**
 * "Edit search" disclosure that becomes the persistent left search panel on wide screens.
 * The form renders exactly once, so field IDs and labels stay unique. Below `xl` it behaves as before. From `xl` up it
 * opens and its summary is hidden. Browsers with `::details-content` show the form before hydration, and the effect
 * covers the rest.
 */
export function SearchPanel({ summary, className = "", children }: { summary: ReactNode; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_SHELL_QUERY);
    const sync = () => {
      if (mq.matches && ref.current) ref.current.open = true;
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return (
    <details ref={ref} className={`group xl:[&::details-content]:[content-visibility:visible] ${className}`}>
      {summary}
      {children}
    </details>
  );
}
