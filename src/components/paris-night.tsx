import { PLANE_PATH } from "./logo";

// Original vector scene (no photos): Paris at night, illuminated tower, warm street windows, dashed flight path.
// Right half of the tower outline (x from centre, y down), mirrored for the left half.
const TOWER_RIGHT: [number, number][] = [[1, 0], [3, 40], [8, 60], [10, 70], [14, 72], [17, 200], [32, 205], [32, 216], [25, 216], [42, 320], [64, 325], [64, 339], [54, 339], [104, 520], [70, 520], [52, 468]];
const pt = ([x, y]: [number, number]) => `${x} ${y}`;
const TOWER =
  `M${TOWER_RIGHT.map(pt).join(" L")} Q0 392 ${-52} 468 L` +
  [...TOWER_RIGHT].reverse().slice(1).map(([x, y]) => pt([-x, y])).join(" L") + "Z";

const STARS = [[120, 60], [260, 140], [410, 40], [560, 110], [700, 50], [820, 160], [960, 70], [1080, 30], [1320, 90], [1400, 180], [640, 210], [330, 250], [1000, 220]];

const BUILDINGS = [
  { x: 0, w: 150, h: 430 },
  { x: 150, w: 120, h: 360 },
  { x: 270, w: 110, h: 300 },
];

export function ParisNight({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 1440 800" preserveAspectRatio="xMaxYMax slice" aria-hidden className={className}>
      <defs>
        <radialGradient id="pn-sky" cx="78%" cy="35%" r="85%">
          <stop offset="0" stopColor="#123a6b" />
          <stop offset=".45" stopColor="#0a2346" />
          <stop offset="1" stopColor="#020b19" />
        </radialGradient>
        <radialGradient id="pn-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ffc861" stopOpacity=".55" />
          <stop offset="1" stopColor="#ffc861" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="pn-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff1c2" />
          <stop offset=".5" stopColor="#ffc24d" />
          <stop offset="1" stopColor="#e8890c" />
        </linearGradient>
        <pattern id="pn-lattice" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0V9" stroke="#3a2205" strokeWidth="1.6" opacity=".55" />
        </pattern>
        <pattern id="pn-windows" width="30" height="40" patternUnits="userSpaceOnUse" x="12" y="20">
          <rect x="8" y="10" width="12" height="18" rx="1" fill="#ffb547" opacity=".75" />
        </pattern>
        <linearGradient id="pn-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset=".55" stopColor="#020b19" stopOpacity="0" />
          <stop offset="1" stopColor="#020b19" />
        </linearGradient>
        <clipPath id="pn-tower"><path d={TOWER} /></clipPath>
      </defs>
      <rect width="1440" height="800" fill="url(#pn-sky)" />
      <g fill="#cfe9ff">
        {STARS.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i % 3 ? 1.2 : 1.8} className="twinkle" style={{ animationDelay: `${(i % 5) * 0.7}s` }} />
        ))}
      </g>
      {/* Tower with warm halo and lattice texture. */}
      <g transform="translate(1180 150)">
        <ellipse cx="0" cy="260" rx="260" ry="330" fill="url(#pn-halo)" />
        <path d={TOWER} fill="url(#pn-gold)" />
        <rect x="-110" y="0" width="220" height="520" fill="url(#pn-lattice)" clipPath="url(#pn-tower)" />
        <circle cx="1" cy="2" r="4" fill="#fff6d6" />
      </g>
      {/* Haussmann-style blocks with lit windows on the left. */}
      {BUILDINGS.map(({ x, w, h }) => (
        <g key={x}>
          <path d={`M${x} 800V${800 - h}l18 -34h${w - 36}l18 34V800Z`} fill="#06111f" />
          <rect x={x + 8} y={820 - h} width={w - 16} height={h - 80} fill="url(#pn-windows)" />
        </g>
      ))}
      {/* Skyline of domes and spires along the bottom. */}
      <path
        d="M380 800V700h40v-30h20v30h50v-50c0-30 40-30 40 0v50h60v-20h30v-60l10-30 10 30v60h30v40h70v-40c0-50 80-50 80 0v40h60v-30h40v-40h20v40h50v-25c0-25 50-25 50 0v25h90v-30h30v30h80v-50l15-25 15 25v50h60v-20h60v120Z"
        fill="#041227"
      />
      <path d="M400 760C620 690 860 700 1080 740S1360 760 1440 720" fill="none" stroke="#00bfff" strokeWidth="2.5" strokeDasharray="8 10" opacity=".8" />
      <g fill="#00bfff">
        <path d="M612 712a12 12 0 1 1 24 0c0 9-12 22-12 22s-12-13-12-22Z" />
        <path d="M1060 728a12 12 0 1 1 24 0c0 9-12 22-12 22s-12-13-12-22Z" />
      </g>
      <g transform="translate(1290 180) rotate(-18) scale(2.2)" opacity=".9">
        <path d={PLANE_PATH} fill="#00bfff" />
      </g>
      <path d="M760 360C980 250 1150 210 1290 200" fill="none" stroke="#00bfff" strokeWidth="2.5" strokeDasharray="8 10" opacity=".7" />
      <rect width="1440" height="800" fill="url(#pn-fade)" />
    </svg>
  );
}
