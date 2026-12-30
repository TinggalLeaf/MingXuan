import { useEffect, useRef } from "react";

export type ParticleMode = "petals" | "ink" | "gold" | "stars";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vr: number;
  phase: number;
  vphase: number;
  color: string;
  delay: number;
}

const PETAL_COLORS = ["#f8cdd8", "#f2a0b5", "#e56b8c", "#b73e47", "#fbc7d4", "#d94f70"];
const GOLD_COLORS = ["#f0d494", "#d8b46a", "#fff0c2", "#c9a45c", "#e8cf9a"];

export default function ParticleCanvas({
  mode,
  duration = 3500,
  originX,
  originY,
  count,
}: {
  mode: ParticleMode;
  duration?: number;
  originX?: number;
  originY?: number;
  count?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let w = window.innerWidth;
    let h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const total = count ?? (mode === "petals" ? 95 : mode === "gold" ? 110 : mode === "stars" ? 90 : 64);
    const particles: Particle[] = Array.from({ length: total }, (_, i) => {
      if (mode === "petals") {
        return {
          x: Math.random() * (w + 300) - 150,
          y: -30 - Math.random() * (h * 0.85),
          vx: 35 + Math.random() * 85,
          vy: 75 + Math.random() * 110,
          size: 7 + Math.random() * 10,
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 3,
          phase: Math.random() * Math.PI * 2,
          vphase: 2 + Math.random() * 3,
          color: PETAL_COLORS[i % PETAL_COLORS.length],
          delay: Math.random() * 700,
        };
      }
      if (mode === "gold") {
        const fromBottom = Math.random() < 0.6;
        return {
          x: Math.random() * w,
          y: fromBottom ? h + 20 : -20 - Math.random() * h * 0.6,
          vx: (Math.random() - 0.5) * 45,
          vy: fromBottom ? -(50 + Math.random() * 90) : 70 + Math.random() * 120,
          size: 2 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 6,
          phase: Math.random() * Math.PI * 2,
          vphase: 3 + Math.random() * 5,
          color: GOLD_COLORS[i % GOLD_COLORS.length],
          delay: Math.random() * 900,
        };
      }
      if (mode === "ink") {
        const ox = originX ?? w / 2;
        const oy = originY ?? h / 2;
        const ang = Math.random() * Math.PI * 2;
        const speed = 70 + Math.random() * 360;
        return {
          x: ox,
          y: oy,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          size: 2 + Math.random() * 9,
          rot: 0,
          vr: 0,
          phase: Math.random() * Math.PI * 2,
          vphase: 0,
          color: i % 5 === 0 ? "#d8b46a" : "#1b1814",
          delay: Math.random() * 120,
        };
      }
      return {
        x: Math.random() * w,
        y: Math.random() * h * 0.85,
        vx: 0,
        vy: 0,
        size: 1 + Math.random() * 2.2,
        rot: 0,
        vr: 0,
        phase: Math.random() * Math.PI * 2,
        vphase: 1.5 + Math.random() * 3,
        color: GOLD_COLORS[i % GOLD_COLORS.length],
        delay: Math.random() * 500,
      };
    });

    const meteors = mode === "stars"
      ? [0, 1, 2, 3].map((i) => ({ x: w * (0.15 + i * 0.22), y: h * (0.08 + (i % 2) * 0.14), start: 250 + i * 620 }))
      : [];

    const start = performance.now();
    let prev = start;

    const drawPetal = (p: Particle, alpha: number) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      const flip = Math.cos(p.phase);
      ctx.scale(Math.max(0.2, Math.abs(flip)), 1);
      ctx.globalAlpha = alpha * 0.92;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      const s = p.size;
      ctx.moveTo(0, -s);
      ctx.bezierCurveTo(s * 0.95, -s * 0.9, s * 1.05, s * 0.45, 0, s);
      ctx.bezierCurveTo(-s * 1.05, s * 0.45, -s * 0.95, -s * 0.9, 0, -s);
      ctx.fill();
      ctx.strokeStyle = "rgba(183,62,71,0.28)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    };

    const tick = (now: number) => {
      const elapsed = now - start;
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      ctx.clearRect(0, 0, w, h);

      if (elapsed > duration) return;

      const globalFade = Math.min(1, elapsed / 350, (duration - elapsed) / 650);

      if (mode === "ink") {
        const ox = originX ?? w / 2;
        const oy = originY ?? h / 2;
        const washT = Math.min(1, elapsed / 1200);
        const washR = 60 + washT * Math.min(w, h) * 0.34;
        const grad = ctx.createRadialGradient(ox, oy, 10, ox, oy, washR);
        grad.addColorStop(0, `rgba(244,236,216,${0.58 * (1 - washT)})`);
        grad.addColorStop(0.65, `rgba(231,220,194,${0.32 * (1 - washT)})`);
        grad.addColorStop(1, "rgba(231,220,194,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ox, oy, washR, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const p of particles) {
        if (elapsed < p.delay) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        p.phase += p.vphase * dt;

        if (mode === "petals") {
          p.vx += Math.sin(p.phase * 0.7) * 28 * dt;
          drawPetal(p, globalFade);
        } else if (mode === "ink") {
          p.vx *= 0.95;
          p.vy = p.vy * 0.95 + 180 * dt;
          ctx.globalAlpha = Math.max(0, globalFade * 0.85);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size, p.size * (0.7 + 0.3 * Math.abs(Math.cos(p.phase))), 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (mode === "gold") {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = globalFade * (0.45 + 0.55 * Math.abs(Math.sin(p.phase)));
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
          ctx.restore();
        } else {
          ctx.globalAlpha = Math.max(0, globalFade * (0.3 + 0.7 * Math.abs(Math.sin(p.phase))));
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (const m of meteors) {
        const t = (elapsed - m.start) / 900;
        if (t < 0 || t > 1) continue;
        const mx = m.x + t * 340;
        const my = m.y + t * 190;
        const lg = ctx.createLinearGradient(mx - 140, my - 78, mx, my);
        lg.addColorStop(0, "rgba(240,212,148,0)");
        lg.addColorStop(1, `rgba(255,240,194,${0.9 * (1 - t * 0.5)})`);
        ctx.strokeStyle = lg;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(mx - 140, my - 78);
        ctx.lineTo(mx, my);
        ctx.stroke();
        ctx.fillStyle = "#fff6d6";
        ctx.beginPath();
        ctx.arc(mx, my, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [mode, duration, originX, originY, count]);

  return <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 h-full w-full" aria-hidden />;
}
