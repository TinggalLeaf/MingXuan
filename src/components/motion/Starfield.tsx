import { useMemo } from "react";

/**
 * 山水星宿背景：水墨远山叠嶂、淡月晕与疏朗星点连线。
 * 用于 Hero 区卷首装饰，pointer-events-none。
 */
export default function Starfield({ count = 36 }: { count?: number }) {
  const stars = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: (i * 73.7 + 13) % 100,
        top: (i * 37.3 + 5) % 62,
        size: i % 7 === 0 ? 2.6 : 1 + ((i * 7) % 2),
        delay: (i * 0.37) % 2.8,
        dur: 3.2 + ((i * 11) % 20) / 10,
      })),
    [count]
  );

  return (
    <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden>
      <div className="anim-float absolute right-[13%] top-8 h-28 w-28 rounded-full bg-gold-300/10 blur-2xl" />
      <div className="absolute right-[14.5%] top-11 h-20 w-20 rounded-full border border-gold-300/20 bg-gold-200/8" />

      {stars.map((s, i) => (
        <span
          key={i}
          className="anim-twinkle absolute rounded-full bg-gold-300"
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: s.size,
            height: s.size,
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.dur}s`,
          }}
        />
      ))}

      <svg
        viewBox="0 0 1440 360"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-52 w-full sm:h-64"
      >
        <defs>
          <linearGradient id="mx-mt-far" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d8b46a" stopOpacity={0.13} />
            <stop offset="100%" stopColor="#d8b46a" stopOpacity={0.01} />
          </linearGradient>
          <linearGradient id="mx-mt-mid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8a7550" stopOpacity={0.16} />
            <stop offset="100%" stopColor="#8a7550" stopOpacity={0.03} />
          </linearGradient>
          <linearGradient id="mx-mt-near" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3d7a5e" stopOpacity={0.12} />
            <stop offset="100%" stopColor="#3d7a5e" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <path
          d="M0 250 Q120 180 240 218 T470 150 Q540 120 620 175 T880 135 Q960 95 1060 168 T1290 152 Q1370 130 1440 175 L1440 360 L0 360 Z"
          fill="url(#mx-mt-far)"
        />
        <path
          d="M0 285 Q160 220 310 262 T590 205 Q670 172 760 238 T1040 208 Q1140 165 1240 238 T1440 225 L1440 360 L0 360 Z"
          fill="url(#mx-mt-mid)"
        />
        <path
          d="M0 322 Q210 278 420 306 T820 282 Q940 254 1100 302 T1440 292 L1440 360 L0 360 Z"
          fill="url(#mx-mt-near)"
        />
      </svg>
    </div>
  );
}
