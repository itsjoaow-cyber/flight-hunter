/** Airliner silhouette pointing right, in a 24×24 box. Shared by the logo, app icon and hero. */
export const PLANE_PATH =
  "M21 11.2 14 10.6 9.6 3.5H7.8l2.6 6.9-5.2-.4-1.8-2.4H2l1 4.4-1 4.4h1.4l1.8-2.4 5.2-.4-2.6 6.9h1.8l4.4-7.1 7-.6c.9-.1 1.4-.4 1.4-.8s-.5-.7-1.4-.8Z";

/**
 * NIP Hunter wordmark: white NIP, cyan HUNTER, bold italic, cyan plane on a dashed flight path.
 * `nip` lets the light-background variant use navy instead of white.
 */
export function Logo({ className = "", tagline = false, nip = "#f5f8fc" }: { className?: string; tagline?: boolean; nip?: string }) {
  const h = tagline ? 132 : 100;
  return (
    <svg viewBox={`0 0 420 ${h}`} role="img" aria-label="NIP Hunter" className={className} style={{ fontFamily: "var(--font-exo2), var(--font-inter), sans-serif" }}>
      <path d="M14 86C40 30 110 10 168 14" fill="none" stroke="#00bfff" strokeWidth="4" strokeLinecap="round" strokeDasharray="9 9" />
      <g transform="translate(160 -6) rotate(8) scale(2.3)">
        <path d={PLANE_PATH} fill="#00bfff" />
      </g>
      <text x="22" y="90" fontSize="72" fontWeight="900" fontStyle="italic" textLength="392" lengthAdjust="spacingAndGlyphs" letterSpacing="-2">
        <tspan fill={nip}>NIP</tspan>
        <tspan fill="#00bfff" dx="10">HUNTER</tspan>
      </text>
      {tagline && (
        <g fill="#a7b7ca" stroke="#00bfff" strokeWidth="2">
          <line x1="22" y1="118" x2="62" y2="118" />
          <line x1="372" y1="118" x2="412" y2="118" />
          <text x="217" y="124" fontSize="17" fontWeight="600" letterSpacing="6" textAnchor="middle" stroke="none">TRAVEL WITHOUT LIMITS</text>
        </g>
      )}
    </svg>
  );
}

/** Square app mark: plane on the dashed path, on midnight navy. */
export function AppMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className}>
      <rect width="64" height="64" rx="14" fill="#07182b" />
      <path d="M10 50C18 30 30 20 44 18" fill="none" stroke="#00bfff" strokeWidth="3" strokeLinecap="round" strokeDasharray="5 5" />
      <g transform="translate(30 6) rotate(-20 12 12) scale(1.3)">
        <path d={PLANE_PATH} fill="#00bfff" />
      </g>
    </svg>
  );
}
