import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// Concept C token contract (docs/design/concept-c.md): keep documented pairs readable and the
// warm savings accent reserved for verified savings signals.
const root = join(__dirname, "..", "..");
const css = readFileSync(join(__dirname, "globals.css"), "utf8");

function tokens(): Record<string, string> {
  const block = css.match(/:root\s*\{([^}]*)\}/)?.[1] ?? "";
  const out: Record<string, string> = {};
  for (const [, name, value] of block.matchAll(/--([\w-]+):\s*([^;]+);/g)) out[name] = value.trim();
  // Resolve simple aliases such as --raised: var(--soft).
  for (const [k, v] of Object.entries(out)) {
    const alias = v.match(/^var\(--([\w-]+)\)$/)?.[1];
    if (alias && out[alias]) out[k] = out[alias];
  }
  return out;
}

function luminance(hex: string): number {
  const n = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("Concept C design tokens", () => {
  const t = tokens();

  it("keeps the brand palette: midnight navy canvas and electric cyan accent", () => {
    expect(t.canvas).toBe("#020b19");
    expect(t.accent).toBe("#00bfff");
    expect(t.glow).toBe("#005f8f");
    expect(css).toMatch(/--color-glow:\s*var\(--glow\)/);
  });

  it("matches the Figma shape and typography contract", () => {
    expect(css).toMatch(/--radius-panel:\s*1\.5rem/); // 24px desktop panel (Figma 2:176)
    // Type scale from Foundations 5:457 (size / line height).
    expect(css).toMatch(/--text-code-xl:\s*3\.5rem;\s*--text-code-xl--line-height:\s*3\.5rem/);
    expect(css).toMatch(/--text-display:\s*2\.5rem;\s*--text-display--line-height:\s*2\.75rem/);
    expect(css).toMatch(/--text-title:\s*1\.125rem;\s*--text-title--line-height:\s*1\.5rem/);
    expect(css).toMatch(/--text-body:\s*0\.9375rem;\s*--text-body--line-height:\s*1\.375rem/);
    expect(css).toMatch(/--text-label:\s*0\.8125rem;\s*--text-label--line-height:\s*1\.125rem/);
    expect(t.cta).toBe(t.ink);
    // Headings and display use the Satoshi slot; Exo 2 is reserved for the logo/brand mark.
    expect(css).toMatch(/--font-display:\s*var\(--font-satoshi/);
    expect(css).toMatch(/--font-brand:\s*var\(--font-exo2\)/);
    const headingRule = css.match(/h1,\s*h2\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(headingRule).not.toMatch(/exo2|font-brand/);
    const exoUsers: string[] = [];
    const scan = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) scan(path);
        else if (/\.tsx$/.test(name) && /--font-exo2|font-brand/.test(readFileSync(path, "utf8"))) exoUsers.push(relative(root, path).split("\\").join("/"));
      }
    };
    scan(join(root, "src"));
    expect(exoUsers.sort()).toEqual(["src/app/layout.tsx", "src/components/logo.tsx"]);
  });

  const pairs: [fg: string, bg: string][] = [
    ["ink", "canvas"],
    ["ink", "surface"],
    ["ink", "raised"],
    ["muted", "canvas"],
    ["muted", "surface"],
    ["muted", "raised"],
    ["on-accent", "accent"],
    ["on-accent", "accent-strong"],
    ["accent-strong", "accent-soft"],
    ["accent", "surface"],
    ["ink", "glow"],
    ["saving", "saving-soft"],
    ["saving", "surface"],
    ["saving", "canvas"],
    ["caution", "surface"],
    ["danger", "surface"],
    ["on-accent", "success"],
    ["on-cta", "cta"],
  ];
  it.each(pairs)("%s on %s meets WCAG AA (4.5:1)", (fg, bg) => {
    expect(t[fg], fg).toMatch(/^#[0-9a-f]{6}$/i);
    expect(t[bg], bg).toMatch(/^#[0-9a-f]{6}$/i);
    expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it("uses the warm saving accent only for verified savings signals", () => {
    // Badge defines the tone; deal-card and fare-row render it for annotateNotable output. Adding a new
    // use means confirming it is backed by annotateNotable and updating docs/design/concept-c.md.
    const allowed = new Set(["src/app/globals.css", "src/app/design-tokens.test.ts", "src/components/ui.tsx", "src/components/deal-card.tsx", "src/components/fare-row.tsx"]);
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.(tsx?|css)$/.test(name) && /(-saving\b|-saving-|tone="saving"|var\(--saving)/.test(readFileSync(path, "utf8"))) {
          const rel = relative(root, path).split("\\").join("/");
          if (!allowed.has(rel)) offenders.push(rel);
        }
      }
    };
    walk(join(root, "src"));
    expect(offenders).toEqual([]);
  });
});
