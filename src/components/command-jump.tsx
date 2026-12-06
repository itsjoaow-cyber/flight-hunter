"use client";

import { useCallback, useEffect } from "react";
import { Icon } from "./icons";

/** The search form's destination field, falling back to the origin when "Anywhere" replaces it. */
export function jumpTarget(doc: Pick<Document, "getElementById">): HTMLElement | null {
  return doc.getElementById("to-add") ?? doc.getElementById("to-0") ?? doc.getElementById("origin");
}

/**
 * Concept C command search (Figma 2:2, "Jump to an airport or city · Ctrl K"), desktop home only.
 * It is a shortcut, not a second search: clicking it or pressing Ctrl/⌘+K moves focus into the existing
 * search form's airport field, so there is still exactly one form and one airport picker.
 */
export function CommandJump({ className = "" }: { className?: string }) {
  const jump = useCallback(() => {
    const el = jumpTarget(document);
    if (!el) return;
    el.focus();
    el.scrollIntoView({ block: "nearest" });
  }, []);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 80rem)");
    const onKey = (e: KeyboardEvent) => {
      if (!wide.matches || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      jump();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [jump]);

  return (
    <button
      type="button"
      onClick={jump}
      aria-keyshortcuts="Control+K Meta+K"
      className={`items-center gap-3 rounded-full border border-line/70 bg-surface/60 py-1.5 pl-[1.125rem] pr-1.5 text-left text-[0.9375rem] text-muted backdrop-blur-md transition-colors hover:border-accent/60 hover:text-ink ${className}`}
    >
      <Icon name="search" className="size-[1.125rem] shrink-0" />
      <span className="min-w-0 flex-1 truncate">Jump to an airport or city</span>
      <kbd className="rounded-xl border border-line/70 bg-raised px-3 py-1.5 font-sans text-sm text-ink">Ctrl K</kbd>
    </button>
  );
}
