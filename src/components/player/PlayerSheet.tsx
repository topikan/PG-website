"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { coverSrc } from "@/lib/asset";
import { usePlayer } from "./PlayerProvider";
import SeekBar from "./SeekBar";
import { fmtTime } from "./time";
import { IconBack15, IconChevron, IconFwd15, IconNext, IconPause, IconPlay } from "../Icons";

// Развёрнутый плеер: большая обложка, крупная полоса со временем и переход на точное время (часы, минуты, секунды)
export default function PlayerSheet({ onClose }: { onClose: () => void }) {
  const p = usePlayer();
  const [jump, setJump] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const over = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    box.current?.querySelector<HTMLElement>(".psheet__down")?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key !== "Tab" || !box.current) return;
      const f = box.current.querySelectorAll<HTMLElement>("button, a[href], input");
      const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) (e.preventDefault(), z.focus());
      else if (!e.shiftKey && document.activeElement === z) (e.preventDefault(), a.focus());
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = over;
      prev?.focus?.({ preventScroll: true });
    };
  }, []);
  // смахнули вниз за верхнюю часть — плеер сворачивается
  const swipe = useRef<number | null>(null);

  const t = p.track;
  if (!t) return null;
  return createPortal(
    <div className="psheet" role="dialog" aria-modal="true" aria-label="Плеер" ref={box}>
      <div
        className="psheet__top"
        onTouchStart={(e) => (swipe.current = e.touches[0].clientY)}
        onTouchEnd={(e) => {
          if (swipe.current !== null && e.changedTouches[0].clientY - swipe.current > 60) onClose();
          swipe.current = null;
        }}
      >
        <button className="icon-btn psheet__down" onClick={onClose} aria-label="Свернуть плеер">
          <IconChevron dir="down" size={28} />
        </button>
        {t.cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="psheet__cover" src={coverSrc(t.cover, 600)} alt="" draggable={false} />
        )}
      </div>
      <div className="psheet__body">
        <div className="psheet__names">
          <div className="psheet__title">{t.title}</div>
          <Link href={`/book/${t.workSlug}/?format=audio`} className="psheet__sub" onClick={onClose}>
            {t.subtitle}
          </Link>
        </div>
        <SeekBar big time={p.time} total={p.duration} limit={p.limit} onSeek={p.seek} />
        <div className="psheet__times">
          <button className="psheet__now" onClick={() => setJump(!jump)} aria-expanded={jump} title="Перейти на точное время">
            {fmtTime(p.time)}
          </button>
          <span>{fmtTime(p.duration)}</span>
        </div>
        {jump ? (
          <Jump
            time={p.time}
            total={p.duration}
            onGo={(s) => {
              p.seek(s);
              setJump(false);
            }}
          />
        ) : (
          <button className="psheet__jump" onClick={() => setJump(true)}>
            Перейти на точное время
          </button>
        )}
        <div className="psheet__ctl">
          <button className="psheet__min" onClick={() => p.skip(-60)} aria-label="Назад на минуту">
            −1 мин
          </button>
          <button className="icon-btn" onClick={() => p.skip(-15)} aria-label="Назад на 15 секунд">
            <IconBack15 size={32} />
          </button>
          <button className="player__play psheet__play" onClick={p.toggle} aria-label={p.playing ? "Пауза" : "Слушать"}>
            {p.playing ? <IconPause size={30} /> : <IconPlay size={30} />}
          </button>
          <button className="icon-btn" onClick={() => p.skip(15)} aria-label="Вперёд на 15 секунд">
            <IconFwd15 size={32} />
          </button>
          <button className="psheet__min" onClick={() => p.skip(60)} aria-label="Вперёд на минуту">
            +1 мин
          </button>
        </div>
        <div className="psheet__more">
          <button className="player__rate" onClick={p.cycleRate} aria-label="Скорость">
            {p.rate}×
          </button>
          <button className="psheet__next" onClick={p.next}>
            Следующая <IconNext size={18} />
          </button>
        </div>
        {p.missing && <p className="psheet__msg">Аудио этой главы скоро появится на сайте.</p>}
      </div>
    </div>,
    document.body,
  );
}

// «1 ч 19 мин 13 с» — тремя полями: на телефонной клавиатуре с цифрами нет двоеточия
function Jump({ time, total, onGo }: { time: number; total: number; onGo: (s: number) => void }) {
  const long = total >= 3600;
  const s0 = Math.floor(time);
  const [h, setH] = useState(String(Math.floor(s0 / 3600)));
  const [m, setM] = useState(String(Math.floor((s0 % 3600) / 60)));
  const [s, setS] = useState(String(s0 % 60));
  const n = (x: string) => Number(x.replace(/\D/g, "")) || 0;
  const to = (long ? n(h) * 3600 : 0) + n(m) * 60 + n(s);
  const over = total > 0 && to > total;
  const field = (v: string, set: (x: string) => void, label: string, auto = false) => (
    <label className="psheet__f">
      <input
        value={v}
        onChange={(e) => set(e.target.value.replace(/\D/g, "").slice(0, 3))}
        onFocus={(e) => e.target.select()}
        inputMode="numeric"
        autoFocus={auto}
        aria-label={label}
      />
      <span>{label}</span>
    </label>
  );
  return (
    <form
      className="psheet__form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!over) onGo(to);
      }}
    >
      {long && field(h, setH, "ч", true)}
      {field(m, setM, "мин", !long)}
      {field(s, setS, "сек")}
      <button className="btn btn--red btn--sm" disabled={over}>
        Перейти
      </button>
      {over && <span className="psheet__err">Глава длится {fmtTime(total)}</span>}
    </form>
  );
}
