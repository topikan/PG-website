"use client";

import { useEffect, useRef, useState } from "react";
import { fmtTime } from "./time";

/*
  Полоса перемотки. Пока палец (или мышь) ведёт ползунок — над ним крупно показано время, на которое попадёте;
  сама перемотка происходит, когда отпустили. На компьютере время видно и просто при наведении.
*/
export default function SeekBar({ time, total, limit, onSeek, big = false }: { time: number; total: number; limit: number; onSeek: (s: number) => void; big?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const seek = useRef(onSeek);
  useEffect(() => {
    seek.current = onSeek;
  });
  // событие change у ползунка — «отпустили» (onChange в React срабатывает на каждое движение)
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    const done = () => {
      seek.current(Number(el.value));
      setDrag(null);
    };
    el.addEventListener("change", done);
    return () => el.removeEventListener("change", done);
  }, []);
  const max = total > 0 ? total : 1;
  const at = drag ?? time;
  const pct = (s: number) => Math.min(100, Math.max(0, (s / max) * 100));
  const tip = drag ?? hover;
  return (
    <div className={`player__progress ${big ? "player__progress--big" : ""} ${drag !== null ? "is-drag" : ""}`}>
      {limit !== Infinity && <div className="player__preview" style={{ width: `${pct(limit)}%` }} />}
      <div className="player__fill" style={{ width: `${pct(at)}%` }} />
      {big && <span className="player__knob" style={{ left: `${pct(at)}%` }} aria-hidden />}
      {tip !== null && total > 0 && (
        <span className="player__tip" style={{ left: `clamp(34px, ${pct(tip)}%, calc(100% - 34px))` }} aria-hidden>
          {fmtTime(tip)}
        </span>
      )}
      <input
        ref={input}
        type="range"
        min={0}
        max={max}
        step={1}
        value={Math.min(at, max)}
        onInput={(e) => setDrag(Number(e.currentTarget.value))}
        onChange={() => {}} // всё делают onInput (ведут) и change (отпустили) выше
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse") return;
          const r = e.currentTarget.getBoundingClientRect();
          setHover(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * max);
        }}
        onPointerLeave={() => setHover(null)}
        data-seek
        aria-label="Перемотка"
        aria-valuetext={`${fmtTime(at)} из ${fmtTime(total)}`}
      />
    </div>
  );
}
