"use client";

import { useRef } from "react";
import { POS0, posStyle, type Pos } from "@/lib/framing";

/*
  Кадрирование картинки в баннере: тянете картинку мышкой или пальцем,
  ползунками двигаете и увеличиваете. Сама картинка не меняется — сохраняется только кадр.
*/
export default function Framer({
  src,
  value,
  onChange,
  aspect,
  def = POS0,
  label = "Кадр в баннере",
}: {
  src: string;
  value: Pos;
  onChange: (p: Pos) => void;
  aspect: string; // "1920 / 800"
  def?: Pos;
  label?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const drag = useRef<{ x: number; y: number; p: Pos } | null>(null);
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const set = (p: Partial<Pos>) =>
    onChange({ x: clamp(Math.round(p.x ?? value.x), 0, 100), y: clamp(Math.round(p.y ?? value.y), 0, 100), z: clamp(Math.round((p.z ?? value.z) * 100) / 100, 1, 3) });

  // сколько пикселей «запаса» есть у картинки по каждой оси — чтобы она шла ровно за пальцем
  const range = () => {
    const b = box.current?.getBoundingClientRect();
    const i = img.current;
    if (!b || !i || !i.naturalWidth) return { rx: 1, ry: 1 };
    const s = Math.max(b.width / i.naturalWidth, b.height / i.naturalHeight);
    const ox = i.naturalWidth * s - b.width + b.width * (value.z - 1);
    const oy = i.naturalHeight * s - b.height + b.height * (value.z - 1);
    return { rx: Math.max(ox, 1), ry: Math.max(oy, 1) };
  };

  return (
    <div className="framer">
      <span className="field__label">{label}</span>
      <div
        ref={box}
        className="framer__box"
        style={{ aspectRatio: aspect }}
        tabIndex={0}
        role="application"
        aria-label="Кадр: тяните картинку или нажимайте стрелки"
        onPointerDown={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, p: value };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const { rx, ry } = range();
          set({ x: d.p.x - ((e.clientX - d.x) / rx) * 100, y: d.p.y - ((e.clientY - d.y) / ry) * 100 });
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={(e) => {
          const k: Record<string, Partial<Pos>> = {
            ArrowLeft: { x: value.x - 2 },
            ArrowRight: { x: value.x + 2 },
            ArrowUp: { y: value.y - 2 },
            ArrowDown: { y: value.y + 2 },
            "+": { z: value.z + 0.1 },
            "=": { z: value.z + 0.1 },
            "-": { z: value.z - 0.1 },
          };
          if (k[e.key]) {
            e.preventDefault();
            set(k[e.key]);
          }
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={img} src={src} alt="" draggable={false} style={posStyle(value)} />
        <span className="framer__grid" aria-hidden />
        <span className="framer__tip" aria-hidden>
          Тяните, чтобы сдвинуть
        </span>
      </div>
      <div className="framer__ctl">
        <label>
          <span>По горизонтали</span>
          <input type="range" min={0} max={100} value={value.x} onChange={(e) => set({ x: +e.target.value })} />
        </label>
        <label>
          <span>По вертикали</span>
          <input type="range" min={0} max={100} value={value.y} onChange={(e) => set({ y: +e.target.value })} />
        </label>
        <label>
          <span>Увеличение {Math.round(value.z * 100)}%</span>
          <input type="range" min={100} max={300} step={5} value={Math.round(value.z * 100)} onChange={(e) => set({ z: +e.target.value / 100 })} />
        </label>
        <button type="button" className="ways__btn" onClick={() => onChange(def)}>
          Сбросить кадр
        </button>
      </div>
    </div>
  );
}
