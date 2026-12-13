"use client";

import { useEffect, useRef } from "react";

// Интерактивный дым на фоне: медленно плывёт и расходится от курсора.
// Дёшево по ресурсам: один спрайт клуба дыма рисуется один раз, дальше только копируется.
// На телефоне клубов меньше и нет реакции на курсор; при «уменьшить движение» дым статичный.

type Puff = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  bvx: number;
  bvy: number;
  r: number;
  a: number;
  rot: number;
  vr: number;
  red: boolean;
};

function makeSprite(color: [number, number, number]): HTMLCanvasElement {
  const s = 256;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  // много мелких мягких пятен дают «рваную» фактуру дыма
  for (let i = 0; i < 60; i++) {
    const ang = Math.random() * Math.PI * 2;
    const dist = Math.random() * s * 0.28;
    const x = s / 2 + Math.cos(ang) * dist;
    const y = s / 2 + Math.sin(ang) * dist;
    const r = s * (0.12 + Math.random() * 0.22);
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const [cr, cg, cb] = color;
    grad.addColorStop(0, `rgba(${cr},${cg},${cb},0.07)`);
    grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  }
  return c;
}

export default function Smoke() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const grey = makeSprite([115, 115, 120]);
    const red = makeSprite([170, 18, 18]);

    let w = 0;
    let h = 0;
    const resize = () => {
      // рисуем в половинном разрешении: дым мягкий, разница не видна, а нагрузка в 4 раза меньше
      w = Math.ceil(window.innerWidth / 2);
      h = Math.ceil(window.innerHeight / 2);
      canvas.width = w;
      canvas.height = h;
    };
    resize();

    const count = coarse ? 14 : 30;
    const puffs: Puff[] = Array.from({ length: count }, (_, i) => {
      const edge = Math.random() < 0.65; // гуще по краям и внизу, середина чище для текста
      const x = edge ? (Math.random() < 0.5 ? Math.random() * w * 0.3 : w - Math.random() * w * 0.3) : Math.random() * w;
      const y = edge ? h * (0.4 + Math.random() * 0.7) : Math.random() * h;
      const bvx = (Math.random() - 0.5) * 0.12;
      const bvy = -0.02 - Math.random() * 0.06;
      return {
        x,
        y,
        vx: bvx,
        vy: bvy,
        bvx,
        bvy,
        r: 90 + Math.random() * 160,
        a: 0.22 + Math.random() * 0.3,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.0015,
        red: i % 3 === 0,
      };
    });

    const mouse = { x: -9999, y: -9999, active: false };
    const onMove = (e: PointerEvent) => {
      mouse.x = e.clientX / 2;
      mouse.y = e.clientY / 2;
      mouse.active = true;
    };
    const onLeave = () => {
      mouse.active = false;
    };
    if (!coarse && !reduced) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerleave", onLeave);
    }
    window.addEventListener("resize", resize);

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of puffs) {
        if (!reduced) {
          if (mouse.active) {
            const dx = p.x - mouse.x;
            const dy = p.y - mouse.y;
            const d2 = dx * dx + dy * dy;
            const R = 110;
            if (d2 < R * R && d2 > 1) {
              const d = Math.sqrt(d2);
              const f = (1 - d / R) * 0.35;
              p.vx += (dx / d) * f;
              p.vy += (dy / d) * f;
              p.vr += (dx > 0 ? 1 : -1) * 0.0004;
            }
          }
          // плавно возвращаемся к спокойному дрейфу
          p.vx += (p.bvx - p.vx) * 0.02;
          p.vy += (p.bvy - p.vy) * 0.02;
          p.vr *= 0.99;
          p.x += p.vx;
          p.y += p.vy;
          p.rot += p.vr + 0.0003;
          if (p.y < -p.r) p.y = h + p.r * 0.6;
          if (p.x < -p.r) p.x = w + p.r * 0.6;
          if (p.x > w + p.r) p.x = -p.r * 0.6;
        }
        ctx.save();
        ctx.globalAlpha = p.a;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.drawImage(p.red ? red : grey, -p.r, -p.r, p.r * 2, p.r * 2);
        ctx.restore();
      }
      // лёгкая красная подсветка у курсора
      if (mouse.active && !reduced) {
        const g = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 90);
        g.addColorStop(0, "rgba(209,26,26,0.10)");
        g.addColorStop(1, "rgba(209,26,26,0)");
        ctx.fillStyle = g;
        ctx.fillRect(mouse.x - 90, mouse.y - 90, 180, 180);
      }
    };

    let raf = 0;
    let running = true;
    const loop = () => {
      if (!running) return;
      draw();
      raf = requestAnimationFrame(loop);
    };
    const onVis = () => {
      running = !document.hidden;
      if (running && !reduced) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(loop);
      }
    };

    if (reduced) draw();
    else raf = requestAnimationFrame(loop);
    document.addEventListener("visibilitychange", onVis);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return <canvas ref={ref} className="smoke" aria-hidden />;
}
