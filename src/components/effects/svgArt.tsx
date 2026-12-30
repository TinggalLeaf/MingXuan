import { useId, type CSSProperties } from "react";

export const TRIGRAMS_HOUTIAN = [
  { name: "离", lines: [1, 0, 1], nature: "火" },
  { name: "坤", lines: [0, 0, 0], nature: "地" },
  { name: "兑", lines: [1, 1, 0], nature: "泽" },
  { name: "乾", lines: [1, 1, 1], nature: "天" },
  { name: "坎", lines: [0, 1, 0], nature: "水" },
  { name: "艮", lines: [0, 0, 1], nature: "山" },
  { name: "震", lines: [1, 0, 0], nature: "雷" },
  { name: "巽", lines: [0, 1, 1], nature: "风" },
] as const;

export const STEMS_BRANCHES = "甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥".split("");

const MOUNTAINS_24 = "壬子癸丑艮寅甲卯乙辰巽巳丙午丁未坤申庚酉辛戌乾亥".split("");
const BRANCHES_12 = "子丑寅卯辰巳午未申酉戌亥".split("");

export function TaijiInner() {
  return (
    <g>
      <circle cx={100} cy={100} r={96} fill="#f4ecd8" />
      <path
        d="M100 4 A96 96 0 0 1 100 196 A48 48 0 0 1 100 100 A48 48 0 0 0 100 4 Z"
        fill="#1b1814"
      />
      <circle cx={100} cy={52} r={13} fill="#1b1814" />
      <circle cx={100} cy={148} r={13} fill="#f4ecd8" />
      <circle cx={100} cy={100} r={95} fill="none" stroke="#c9a45c" strokeWidth={3} />
      <circle cx={100} cy={100} r={90} fill="none" stroke="#c9a45c" strokeOpacity={0.35} strokeWidth={0.8} />
    </g>
  );
}

export function TaijiSymbol({
  size = 200,
  className = "",
  style,
}: {
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" className={className} style={style} aria-hidden>
      <TaijiInner />
    </svg>
  );
}

function TrigramBars({ lines, x, y, w, h, gap, color }: { lines: readonly number[]; x: number; y: number; w: number; h: number; gap: number; color: string }) {
  return (
    <g fill={color}>
      {lines.map((yang, i) => {
        const by = y + (2 - i) * (h + gap);
        return yang ? (
          <rect key={i} x={x} y={by} width={w} height={h} rx={0.8} />
        ) : (
          <g key={i}>
            <rect x={x} y={by} width={w * 0.42} height={h} rx={0.8} />
            <rect x={x + w * 0.58} y={by} width={w * 0.42} height={h} rx={0.8} />
          </g>
        );
      })}
    </g>
  );
}

export function BaguaCompassSvg({
  className = "",
  style,
  mode = "slow",
}: {
  className?: string;
  style?: CSSProperties;
  mode?: "slow" | "burst" | "static";
}) {
  const uid = useId().replace(/:/g, "");
  const outerCls = mode === "burst" ? "mx-compass-outer-burst" : mode === "slow" ? "mx-spin-cw-slow" : "";
  const innerCls = mode === "burst" ? "mx-compass-inner-burst" : mode === "slow" ? "mx-spin-ccw-slow" : "";
  const taijiCls = mode === "burst" ? "mx-taiji-burst" : mode === "slow" ? "mx-spin-cw-taiji" : "";

  const hexes = Array.from({ length: 64 }, (_, i) => i);

  return (
    <svg viewBox="-260 -260 520 520" className={className} style={style} aria-hidden>
      <defs>
        <radialGradient id={`disc-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#2b2317" />
          <stop offset="70%" stopColor="#1a150e" />
          <stop offset="100%" stopColor="#120e09" />
        </radialGradient>
        <linearGradient id={`rim-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f0d494" />
          <stop offset="45%" stopColor="#c9a45c" />
          <stop offset="100%" stopColor="#83652f" />
        </linearGradient>
      </defs>

      <circle r={254} fill={`url(#disc-${uid})`} stroke={`url(#rim-${uid})`} strokeWidth={2.5} />
      <circle r={248} fill="none" stroke="#d8b46a" strokeOpacity={0.4} strokeWidth={0.8} />
      <circle r={225} fill="none" stroke="#d8b46a" strokeOpacity={0.55} strokeWidth={1.1} />
      <circle r={201} fill="none" stroke="#d8b46a" strokeOpacity={0.55} strokeWidth={1.1} />
      <circle r={175} fill="none" stroke="#d8b46a" strokeOpacity={0.55} strokeWidth={1.1} />
      <circle r={150} fill="none" stroke="#d8b46a" strokeOpacity={0.5} strokeWidth={1} />
      <circle r={116} fill="none" stroke="#d8b46a" strokeOpacity={0.65} strokeWidth={1.4} />
      <circle r={110} fill="none" stroke="#c8402a" strokeOpacity={0.45} strokeWidth={0.9} />

      <g className={outerCls} style={{ transformOrigin: "0px 0px" }}>
        {MOUNTAINS_24.map((ch, i) => (
          <g key={i} transform={`rotate(${i * 15})`}>
            <line x1={0} y1={-201} x2={0} y2={-225} stroke="#d8b46a" strokeOpacity={0.32} strokeWidth={0.9} />
            <text
              x={0}
              y={-208}
              fill={i % 3 === 1 ? "#e05a3a" : "#e8cf9a"}
              fontSize={12}
              fontFamily='var(--font-song), "Songti SC", serif'
              fontWeight={700}
              textAnchor="middle"
            >
              {ch}
            </text>
          </g>
        ))}
        {BRANCHES_12.map((ch, i) => (
          <g key={ch} transform={`rotate(${i * 30 + 15})`}>
            <circle cx={0} cy={-186} r={9.5} fill="#c8402a" fillOpacity={0.16} stroke="#c9a45c" strokeOpacity={0.5} strokeWidth={0.7} />
            <text
              x={0}
              y={-181.5}
              fill="#f0d494"
              fontSize={12}
              fontFamily='var(--font-kai), "KaiTi", serif'
              textAnchor="middle"
            >
              {ch}
            </text>
          </g>
        ))}
      </g>

      <g className={innerCls} style={{ transformOrigin: "0px 0px" }}>
        {hexes.map((i) => (
          <g key={i} transform={`rotate(${i * 5.625})`}>
            {[0, 1, 2, 3, 4, 5].map((bit) => {
              const yang = (i >> bit) & 1;
              const y = -198 + bit * 3.6;
              return yang ? (
                <rect key={bit} x={-4.5} y={y} width={9} height={2.2} fill="#d8b46a" fillOpacity={0.85} />
              ) : (
                <g key={bit} fill="#d8b46a" fillOpacity={0.85}>
                  <rect x={-4.5} y={y} width={3.7} height={2.2} />
                  <rect x={0.8} y={y} width={3.7} height={2.2} />
                </g>
              );
            })}
            <line x1={0} y1={-175} x2={0} y2={-169} stroke="#c8402a" strokeOpacity={0.6} strokeWidth={0.8} />
          </g>
        ))}
        {TRIGRAMS_HOUTIAN.map((tg, i) => (
          <g key={tg.name} transform={`rotate(${i * 45})`}>
            <TrigramBars lines={tg.lines} x={-13} y={-144} w={26} h={3.6} gap={2.4} color={i % 2 === 0 ? "#f0d494" : "#e8cf9a"} />
            <text
              x={0}
              y={-122}
              fill="#e8cf9a"
              fontSize={15}
              fontWeight={700}
              fontFamily='var(--font-kai), "KaiTi", serif'
              textAnchor="middle"
            >
              {tg.name}
            </text>
          </g>
        ))}
        {STEMS_BRANCHES.slice(0, 10).map((ch, i) => (
          <g key={ch} transform={`rotate(${i * 36 + 18})`}>
            <text
              x={0}
              y={-101}
              fill="#d8b46a"
              fillOpacity={0.8}
              fontSize={9}
              fontFamily='var(--font-song), serif'
              textAnchor="middle"
            >
              {ch}
            </text>
          </g>
        ))}
      </g>

      <g className={taijiCls} style={{ transformOrigin: "0px 0px" }}>
        <svg x={-84} y={-84} width={168} height={168} viewBox="0 0 200 200" overflow="visible">
          <TaijiInner />
        </svg>
      </g>
    </svg>
  );
}

const SEAL_SPECKLES = [
  [28, 42, 2.1], [64, 22, 1.4], [120, 31, 2.4], [164, 55, 1.8], [151, 112, 2.6],
  [42, 132, 1.9], [86, 164, 2.2], [138, 172, 1.5], [22, 95, 2.4], [176, 150, 1.7],
  [95, 58, 1.3], [118, 136, 1.8], [55, 88, 1.2], [148, 76, 1.4], [34, 168, 1.6],
  [170, 24, 1.5], [82, 118, 1.1], [108, 88, 1.5],
];

export function SealArt({
  text = "玄",
  size = 160,
  className = "",
  style,
}: {
  text?: string;
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const uid = useId().replace(/:/g, "");
  const chars = Array.from(text || "玄").slice(0, 4);
  const layout =
    chars.length === 1
      ? [{ ch: chars[0], x: 100, y: 134, fs: 116 }]
      : chars.length === 2
        ? [
            { ch: chars[0], x: 100, y: 82, fs: 74 },
            { ch: chars[1], x: 100, y: 158, fs: 74 },
          ]
        : chars.length === 3
          ? [
              { ch: chars[0], x: 132, y: 84, fs: 62 },
              { ch: chars[1], x: 132, y: 156, fs: 62 },
              { ch: chars[2], x: 66, y: 124, fs: 68 },
            ]
          : [
              { ch: chars[0], x: 134, y: 82, fs: 60 },
              { ch: chars[1], x: 134, y: 154, fs: 60 },
              { ch: chars[2] ?? chars[0], x: 66, y: 82, fs: 60 },
              { ch: chars[3] ?? chars[0], x: 66, y: 154, fs: 60 },
            ];

  return (
    <svg width={size} height={size} viewBox="0 0 200 200" className={className} style={style} aria-hidden>
      <defs>
        <filter id={`rough-${uid}`} x="-8%" y="-8%" width="116%" height="116%">
          <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves={3} seed={7} result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale={4.2} xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <linearGradient id={`cinn-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d4452f" />
          <stop offset="60%" stopColor="#c03f2b" />
          <stop offset="100%" stopColor="#9e2a1c" />
        </linearGradient>
      </defs>
      <g filter={`url(#rough-${uid})`}>
        <rect x={14} y={14} width={172} height={172} rx={9} fill={`url(#cinn-${uid})`} />
        <rect x={24} y={24} width={152} height={152} rx={5} fill="none" stroke="#fdf3e3" strokeWidth={4.2} opacity={0.94} />
        {layout.map((p, i) => (
          <text
            key={i}
            x={p.x}
            y={p.y}
            fill="#fdf3e3"
            fontSize={p.fs}
            fontWeight={700}
            fontFamily='var(--font-kai), "KaiTi", "STKaiti", serif'
            textAnchor="middle"
            style={{ letterSpacing: "0.02em" }}
          >
            {p.ch}
          </text>
        ))}
        {SEAL_SPECKLES.map(([cx, cy, r], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} fill="#f4ecd8" opacity={0.5} />
        ))}
      </g>
    </svg>
  );
}

export function CoinFaceArt({ text = "乾隆通宝" }: { text?: string }) {
  const uid = useId().replace(/:/g, "");
  const chars = Array.from(text);
  const slots = chars.length >= 4 ? chars.slice(0, 4) : [chars[0] ?? "乾", chars[1] ?? "隆", "通", "宝"];
  const pos = [
    { x: 60, y: 28 },
    { x: 60, y: 105 },
    { x: 97, y: 65 },
    { x: 23, y: 65 },
  ];
  return (
    <svg viewBox="0 0 120 120" width="100%" height="100%" aria-hidden>
      <defs>
        <radialGradient id={`brz-${uid}`} cx="38%" cy="34%" r="68%">
          <stop offset="0%" stopColor="#f0d494" />
          <stop offset="45%" stopColor="#cfa050" />
          <stop offset="85%" stopColor="#9c722e" />
          <stop offset="100%" stopColor="#6b4b1b" />
        </radialGradient>
      </defs>
      <circle cx={60} cy={60} r={57} fill={`url(#brz-${uid})`} stroke="#5c3f18" strokeWidth={1.5} />
      <circle cx={60} cy={60} r={53} fill="none" stroke="#f5dd9e" strokeOpacity={0.75} strokeWidth={1.6} />
      <circle cx={60} cy={60} r={50} fill="none" stroke="#7c5822" strokeOpacity={0.5} strokeWidth={1} />
      <circle cx={33} cy={80} r={5} fill="#3d7a5e" opacity={0.14} />
      <circle cx={84} cy={34} r={4} fill="#3d7a5e" opacity={0.12} />
      <rect x={44} y={44} width={32} height={32} fill="#1c1409" stroke="#6e4f1f" strokeWidth={4} />
      <rect x={45.5} y={45.5} width={29} height={29} fill="none" stroke="#f0d494" strokeOpacity={0.65} strokeWidth={1.2} />
      {pos.map((p, i) => (
        <text
          key={i}
          x={p.x}
          y={p.y}
          fill="#3b270e"
          stroke="#f4d78d"
          strokeWidth={0.35}
          fontSize={22}
          fontWeight={700}
          fontFamily='var(--font-kai), "KaiTi", serif'
          textAnchor="middle"
        >
          {slots[i]}
        </text>
      ))}
    </svg>
  );
}

export function CoinBackArt() {
  return (
    <svg viewBox="0 0 120 120" width="100%" height="100%" aria-hidden>
      <circle cx={60} cy={60} r={57} fill="#b88b3e" stroke="#5c3f18" strokeWidth={1.5} />
      <circle cx={60} cy={60} r={53} fill="none" stroke="#f0d494" strokeOpacity={0.65} strokeWidth={1.6} />
      <rect x={44} y={44} width={32} height={32} fill="#1c1409" stroke="#6e4f1f" strokeWidth={4} />
      <path d="M52 34 q6 -10 12 0 q6 -8 8 2" fill="none" stroke="#4a3312" strokeWidth={3} strokeLinecap="round" />
      <path d="M50 92 q8 -12 14 -2 q6 -10 10 0" fill="none" stroke="#4a3312" strokeWidth={3} strokeLinecap="round" />
      <path d="M28 50 q-10 8 2 14 q-8 6 2 10" fill="none" stroke="#4a3312" strokeWidth={3} strokeLinecap="round" />
      <path d="M92 48 q10 8 -2 14 q8 6 -2 10" fill="none" stroke="#4a3312" strokeWidth={3} strokeLinecap="round" />
    </svg>
  );
}

export function Coin3D({ text = "乾隆通宝", className = "", style }: { text?: string; className?: string; style?: CSSProperties }) {
  return (
    <div className={`relative ${className}`} style={{ transformStyle: "preserve-3d", ...style }}>
      <div className="absolute inset-0" style={{ backfaceVisibility: "hidden" }}>
        <CoinFaceArt text={text} />
      </div>
      <div className="absolute inset-0" style={{ backfaceVisibility: "hidden", transform: "rotateX(180deg)" }}>
        <CoinBackArt />
      </div>
    </div>
  );
}

export function ButterflyArt({ className = "", style, delay = "0s" }: { className?: string; style?: CSSProperties; delay?: string }) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 120 120" className={className} style={style} aria-hidden>
      <defs>
        <linearGradient id={`wng-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3a2b1c" />
          <stop offset="55%" stopColor="#1b1814" />
          <stop offset="100%" stopColor="#6e5326" />
        </linearGradient>
      </defs>
      <g className="mx-butterfly-wing" style={{ transformOrigin: "60px 60px", animationDelay: delay }}>
        <path d="M60 58 C42 8 4 2 7 34 C10 55 36 63 60 63 Z" fill={`url(#wng-${uid})`} stroke="#e8cf9a" strokeWidth={1.6} />
        <path d="M60 63 C28 63 10 76 22 95 C34 110 56 92 60 75 Z" fill={`url(#wng-${uid})`} stroke="#d8b46a" strokeWidth={1.4} />
        <path d="M58 58 L22 22 M58 59 L16 36 M58 61 L28 50 M58 65 L30 82 M58 68 L40 92" stroke="#d8b46a" strokeOpacity={0.7} strokeWidth={1} />
        <circle cx={24} cy={28} r={4.5} fill="none" stroke="#f0d494" strokeWidth={1.4} />
        <circle cx={20} cy={42} r={2.2} fill="#c8402a" />
        <circle cx={30} cy={84} r={3} fill="none" stroke="#e8cf9a" strokeWidth={1.1} />
      </g>
      <g className="mx-butterfly-wing" style={{ transformOrigin: "60px 60px", animationDelay: delay }}>
        <path d="M60 58 C78 8 116 2 113 34 C110 55 84 63 60 63 Z" fill={`url(#wng-${uid})`} stroke="#e8cf9a" strokeWidth={1.6} />
        <path d="M60 63 C92 63 110 76 98 95 C86 110 64 92 60 75 Z" fill={`url(#wng-${uid})`} stroke="#d8b46a" strokeWidth={1.4} />
        <path d="M62 58 L98 22 M62 59 L104 36 M62 61 L92 50 M62 65 L90 82 M62 68 L80 92" stroke="#d8b46a" strokeOpacity={0.7} strokeWidth={1} />
        <circle cx={96} cy={28} r={4.5} fill="none" stroke="#f0d494" strokeWidth={1.4} />
        <circle cx={100} cy={42} r={2.2} fill="#c8402a" />
        <circle cx={90} cy={84} r={3} fill="none" stroke="#e8cf9a" strokeWidth={1.1} />
      </g>
      <ellipse cx={60} cy={62} rx={3.2} ry={19} fill="#1b1814" stroke="#d8b46a" strokeWidth={1} />
      <circle cx={60} cy={42} r={4} fill="#1b1814" stroke="#d8b46a" strokeWidth={0.8} />
      <path d="M58 39 Q50 26 43 26 M62 39 Q70 26 77 26" fill="none" stroke="#e8cf9a" strokeWidth={1.3} strokeLinecap="round" />
    </svg>
  );
}

export function LanternArt({ className = "", style, palace = false }: { className?: string; style?: CSSProperties; palace?: boolean }) {
  const uid = useId().replace(/:/g, "");
  if (palace) {
    return (
      <svg viewBox="0 0 100 150" className={className} style={style} aria-hidden>
        <defs>
          <radialGradient id={`pl-${uid}`} cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor="#ffb347" stopOpacity={0.95} />
            <stop offset="45%" stopColor="#d4452f" />
            <stop offset="100%" stopColor="#7a1d12" />
          </radialGradient>
        </defs>
        <line x1={50} y1={0} x2={50} y2={20} stroke="#d8b46a" strokeWidth={1.5} />
        <rect x={26} y={18} width={48} height={9} rx={3} fill="#c9a45c" stroke="#6e4f1f" />
        <ellipse cx={50} cy={64} rx={36} ry={38} fill={`url(#pl-${uid})`} stroke="#e8cf9a" strokeWidth={1.6} />
        <path d="M32 28 Q24 64 32 100 M50 26 L50 102 M68 28 Q76 64 68 100" fill="none" stroke="#f0d494" strokeOpacity={0.5} strokeWidth={1.2} />
        <text x={50} y={73} textAnchor="middle" fill="#f0d494" fontSize={26} fontFamily='var(--font-kai), serif' fontWeight={700}>福</text>
        <rect x={28} y={99} width={44} height={8} rx={2} fill="#c9a45c" stroke="#6e4f1f" />
        <path d="M50 107 L50 140 M44 108 L41 136 M56 108 L59 136" stroke="#c8402a" strokeWidth={2.2} strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 120 150" className={className} style={style} aria-hidden>
      <defs>
        <radialGradient id={`kl-${uid}`} cx="50%" cy="72%" r="70%">
          <stop offset="0%" stopColor="#fff3c4" />
          <stop offset="30%" stopColor="#ffd166" stopOpacity={0.98} />
          <stop offset="68%" stopColor="#e88b3a" stopOpacity={0.92} />
          <stop offset="100%" stopColor="#b73e47" stopOpacity={0.85} />
        </radialGradient>
      </defs>
      <path
        d="M38 18 Q60 10 82 18 L104 120 Q60 134 16 120 Z"
        fill={`url(#kl-${uid})`}
        stroke="#f0d494"
        strokeOpacity={0.55}
        strokeWidth={1.2}
      />
      <path d="M46 20 L36 122 M60 18 L60 126 M74 20 L84 122" stroke="#a53120" strokeOpacity={0.22} strokeWidth={1.4} />
      <ellipse cx={60} cy={122} rx={44} ry={6} fill="#5c2b16" opacity={0.7} />
      <ellipse cx={60} cy={120} rx={24} ry={8} fill="#ffe9a8" opacity={0.95} />
      <circle cx={60} cy={114} r={18} fill="#fff6d6" opacity={0.45} />
    </svg>
  );
}

export function CloudArt({ className = "", style, color = "#d8b46a" }: { className?: string; style?: CSSProperties; color?: string }) {
  return (
    <svg viewBox="0 0 220 100" className={className} style={style} aria-hidden>
      <path
        d="M22 76 Q6 76 8 60 C10 45 26 42 36 50 C36 28 64 20 78 36 C88 16 124 18 132 38 C148 28 172 36 170 54 C192 50 210 62 204 76 Z"
        fill="currentColor"
        fillOpacity={0.08}
        stroke={color}
        strokeOpacity={0.65}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <path
        d="M56 64 a11 11 0 1 1 14 -10 a6 6 0 1 0 -7 4 M114 60 a13 13 0 1 1 16 -12 M146 66 q10 -10 20 -2"
        fill="none"
        stroke={color}
        strokeOpacity={0.55}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      <path d="M36 84 H180 M68 91 H152" stroke={color} strokeOpacity={0.35} strokeWidth={1.4} strokeLinecap="round" />
    </svg>
  );
}

export function BrushPenArt({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 80 240" className={className} style={style} aria-hidden>
      <defs>
        <linearGradient id="brush-bamboo" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#7a4b26" />
          <stop offset="45%" stopColor="#b9834f" />
          <stop offset="100%" stopColor="#5c3618" />
        </linearGradient>
      </defs>
      <path d="M32 18 Q40 4 48 18 L48 26 L32 26 Z" fill="#c03f2b" stroke="#d8b46a" strokeWidth={1.2} />
      <rect x={30} y={26} width={20} height={122} rx={6} fill="url(#brush-bamboo)" stroke="#3d2510" strokeWidth={1} />
      <rect x={28} y={144} width={24} height={14} rx={3} fill="#2b2519" stroke="#d8b46a" strokeWidth={1.2} />
      <path d="M29 158 Q24 190 40 214 Q56 190 51 158 Z" fill="#f4ecd8" />
      <path d="M30 176 Q28 196 40 214 Q52 196 50 176 Q44 184 40 182 Q36 184 30 176 Z" fill="#1b1814" />
    </svg>
  );
}

export function StickTubeArt({ className = "", style }: { className?: string; style?: CSSProperties }) {
  const uid = useId().replace(/:/g, "");
  const sticks = Array.from({ length: 13 }, (_, i) => {
    const angle = (i - 6) * 5.5;
    const h = 130 + ((i * 17) % 34);
    return { angle, h };
  });
  return (
    <svg viewBox="-130 -210 260 330" className={className} style={style} aria-hidden>
      <defs>
        <linearGradient id={`wood-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#4a2c17" />
          <stop offset="30%" stopColor="#8a5832" />
          <stop offset="55%" stopColor="#6b4123" />
          <stop offset="85%" stopColor="#3d2413" />
          <stop offset="100%" stopColor="#2b180c" />
        </linearGradient>
      </defs>
      {sticks.map((s, i) => (
        <g key={i} transform={`rotate(${s.angle} 0 10)`}>
          <rect x={-5} y={-s.h} width={10} height={s.h + 40} rx={2.5} fill="#d8b980" stroke="#8a6a36" strokeWidth={1} />
          <rect x={-5} y={-s.h} width={10} height={28} rx={2.5} fill="#c8402a" />
          <line x1={-1} y1={-s.h + 36} x2={-1} y2={-s.h + 88} stroke="#b89b5e" strokeWidth={1} opacity={0.7} />
        </g>
      ))}
      <path d="M-64 -34 H64 L54 112 Q0 124 -54 112 Z" fill={`url(#wood-${uid})`} stroke="#c9a45c" strokeWidth={2} />
      <ellipse cx={0} cy={-34} rx={64} ry={12} fill="#2b180c" stroke="#d8b46a" strokeWidth={2} />
      <path d="M-60 8 H60 M-58 76 H58" stroke="#c8402a" strokeWidth={8} opacity={0.88} />
      <path d="M-60 8 H60 M-58 76 H58" stroke="#e8cf9a" strokeWidth={1.2} opacity={0.7} />
      <rect x={-24} y={18} width={48} height={52} rx={4} fill="#1b1814" stroke="#d8b46a" strokeWidth={1.6} />
      <text x={0} y={55} textAnchor="middle" fill="#e8cf9a" fontSize={30} fontFamily='var(--font-kai), serif' fontWeight={700}>签</text>
    </svg>
  );
}
