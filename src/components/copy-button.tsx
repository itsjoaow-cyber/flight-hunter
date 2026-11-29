"use client";

import { useState } from "react";
import { btn } from "./ui";

/** Copies `path` as an absolute URL on this origin. */
export function CopyLinkButton({ path, label = "Copy invite link" }: { path: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={btn.secondary}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(new URL(path, window.location.origin).toString());
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          window.prompt("Copy this link:", new URL(path, window.location.origin).toString());
        }
      }}
    >
      <span aria-live="polite">{copied ? "Copied!" : label}</span>
    </button>
  );
}
