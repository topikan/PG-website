"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fmtDuration } from "@/lib/media";
import { IconPause, IconPlay } from "../Icons";

/*
  Видеоплеер сайта (вместо стандартного браузерного): кнопка по центру, полоса перемотки в цветах сайта,
  ±10 секунд, громкость, скорость, полный экран. Панель прячется, пока видео идёт, и появляется
  от движения мыши или касания. Клавиши: пробел/K — пауза, ← → — 5 секунд, F — полный экран, M — звук.
  На телефоне двойной тап по левому/правому краю — назад/вперёд на 10 секунд.
  Скачать нельзя: нет пункта «Сохранить», нет правой кнопки, нет «картинки в картинке».
*/
const RATES = [1, 1.25, 1.5, 2, 0.75];

const I = {
  back: (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
      <text x="12" y="15.5" fill="currentColor" stroke="none" fontSize="7.5" fontWeight="700" textAnchor="middle" fontFamily="Arial, sans-serif">
        10
      </text>
    </svg>
  ),
  fwd: (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 12a9 9 0 1 1-3-6.7" />
      <path d="M21 4v5h-5" />
      <text x="12" y="15.5" fill="currentColor" stroke="none" fontSize="7.5" fontWeight="700" textAnchor="middle" fontFamily="Arial, sans-serif">
        10
      </text>
    </svg>
  ),
  vol: (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  ),
  mute: (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" />
      <path d="m22 9-6 6M16 9l6 6" />
    </svg>
  ),
  full: (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </svg>
  ),
  unfull: (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
    </svg>
  ),
  replay: (
    <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  ),
};

export default function VideoPlayer({
  src,
  poster,
  title,
  vref,
  onError,
  onPlaying,
  onPlay,
}: {
  src: string;
  poster?: string;
  title: string;
  vref: React.RefObject<HTMLVideoElement | null>;
  onError: () => void;
  onPlaying: () => void;
  onPlay?: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [ended, setEnded] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [buf, setBuf] = useState(0);
  const [vol, setVol] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [fs, setFs] = useState(false);
  const [shown, setShown] = useState(true);
  const [flash, setFlash] = useState<"back" | "fwd" | null>(null);
  const hideT = useRef(0);
  const tap = useRef<{ t: number; x: number } | null>(null);
  const dragging = useRef(false);

  const v = () => vref.current;

  // панель прячется через 2,5 с без движения, пока видео идёт
  const poke = useCallback(() => {
    setShown(true);
    clearTimeout(hideT.current);
    hideT.current = window.setTimeout(() => {
      const el = vref.current;
      if (el && !el.paused && !dragging.current) setShown(false);
    }, 2500);
  }, [vref]);

  const toggle = useCallback(() => {
    const el = vref.current;
    if (!el) return;
    if (el.paused || el.ended) void el.play().catch(() => {});
    else el.pause();
    poke();
  }, [vref, poke]);

  const skip = useCallback(
    (d: number) => {
      const el = vref.current;
      if (!el) return;
      el.currentTime = Math.max(0, Math.min((el.duration || 0) - 0.2, el.currentTime + d));
      setFlash(d < 0 ? "back" : "fwd");
      window.setTimeout(() => setFlash(null), 500);
      poke();
    },
    [vref, poke],
  );

  const toggleFs = useCallback(() => {
    const el = box.current;
    const vid = vref.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!el) return;
    if (document.fullscreenElement) return void document.exitFullscreen().catch(() => {});
    if (el.requestFullscreen) return void el.requestFullscreen().catch(() => vid?.webkitEnterFullscreen?.());
    vid?.webkitEnterFullscreen?.(); // iPhone: полный экран есть только у самого видео
  }, [vref]);

  useEffect(() => {
    const on = () => setFs(document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  useEffect(() => () => clearTimeout(hideT.current), []);

  const onKey = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === "INPUT" && e.key !== " " && e.key.toLowerCase() !== "k") return;
    const k = e.key.toLowerCase();
    if (k === " " || k === "k") (e.preventDefault(), toggle());
    else if (k === "arrowleft") (e.preventDefault(), skip(-5));
    else if (k === "arrowright") (e.preventDefault(), skip(5));
    else if (k === "f") (e.preventDefault(), toggleFs());
    else if (k === "m") (e.preventDefault(), setMute(!muted));
  };

  const setMute = (m: boolean) => {
    const el = v();
    if (!el) return;
    if (!m && el.volume === 0) el.volume = 0.5;
    el.muted = m;
  };

  // нажатие по самому видео: мышью — пауза; пальцем — показать панель, двойной тап по краю — ±10 с
  const onSurface = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") return toggle();
    const now = Date.now();
    const r = box.current!.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const prev = tap.current;
    tap.current = { t: now, x };
    if (prev && now - prev.t < 320 && (x < 0.35 || x > 0.65)) {
      tap.current = null;
      return skip(x < 0.35 ? -10 : 10);
    }
    if (!shown) return poke();
    // одиночный тап при видимой панели — пауза/продолжить (с небольшой задержкой, чтобы не мешать двойному)
    window.setTimeout(() => {
      if (tap.current && tap.current.t === now) toggle();
    }, 330);
  };

  const pct = dur ? (time / dur) * 100 : 0;
  const bpct = dur ? (buf / dur) * 100 : 0;

  return (
    <div
      ref={box}
      className={`vplayer ${playing ? "is-playing" : "is-paused"} ${shown || !playing ? "is-ui" : ""} ${fs ? "is-fs" : ""}`}
      tabIndex={0}
      onKeyDown={onKey}
      onPointerMove={(e) => e.pointerType === "mouse" && poke()}
      onMouseLeave={() => playing && setShown(false)}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={`Видео: ${title}`}
    >
      <video
        ref={vref}
        src={src}
        poster={poster}
        playsInline
        preload="metadata"
        disablePictureInPicture
        controlsList="nodownload noplaybackrate noremoteplayback"
        onContextMenu={(e) => e.preventDefault()}
        onPointerUp={onSurface}
        onPlay={() => {
          setPlaying(true);
          setStarted(true);
          setEnded(false);
          onPlay?.();
          poke();
        }}
        onPause={() => {
          setPlaying(false);
          setShown(true);
        }}
        onEnded={() => {
          setEnded(true);
          setPlaying(false);
          setShown(true);
        }}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => {
          setWaiting(false);
          onPlaying();
        }}
        onCanPlay={() => setWaiting(false)}
        onTimeUpdate={(e) => !dragging.current && setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          setDur(e.currentTarget.duration || 0);
          e.currentTarget.playbackRate = rate;
        }}
        onDurationChange={(e) => setDur(e.currentTarget.duration || 0)}
        onProgress={(e) => {
          const b = e.currentTarget.buffered;
          if (b.length) setBuf(b.end(b.length - 1));
        }}
        onVolumeChange={(e) => {
          setVol(e.currentTarget.volume);
          setMuted(e.currentTarget.muted || e.currentTarget.volume === 0);
        }}
        onError={onError}
      />

      {waiting && playing && <div className="vplayer__spin" aria-label="Загрузка" />}
      {flash && <div className={`vplayer__flash vplayer__flash--${flash}`}>{flash === "back" ? "−10" : "+10"}</div>}

      {(!playing || ended) && !waiting && (
        <button className="vplayer__big" onClick={toggle} aria-label={ended ? "Смотреть снова" : started ? "Продолжить" : "Смотреть"}>
          {ended ? I.replay : <IconPlay size={34} />}
        </button>
      )}

      <div className="vplayer__bar" onPointerDown={() => poke()}>
        <div className="vplayer__seek" style={{ ["--p" as string]: `${pct}%`, ["--b" as string]: `${bpct}%` }}>
          <input
            type="range"
            min={0}
            max={dur || 0}
            step={0.1}
            value={Math.min(time, dur || 0)}
            aria-label="Перемотка"
            onPointerDown={() => (dragging.current = true)}
            onPointerUp={() => (dragging.current = false)}
            onChange={(e) => {
              const t = Number(e.target.value);
              setTime(t);
              const el = v();
              if (el) el.currentTime = t;
            }}
          />
        </div>
        <div className="vplayer__row">
          <button onClick={toggle} aria-label={playing ? "Пауза" : "Смотреть"}>
            {playing ? <IconPause size={22} /> : <IconPlay size={22} />}
          </button>
          <button onClick={() => skip(-10)} aria-label="Назад на 10 секунд">
            {I.back}
          </button>
          <button onClick={() => skip(10)} aria-label="Вперёд на 10 секунд">
            {I.fwd}
          </button>
          <div className="vplayer__vol">
            <button onClick={() => setMute(!muted)} aria-label={muted ? "Включить звук" : "Выключить звук"}>
              {muted ? I.mute : I.vol}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : vol}
              aria-label="Громкость"
              style={{ ["--p" as string]: `${(muted ? 0 : vol) * 100}%` }}
              onChange={(e) => {
                const el = v();
                if (!el) return;
                el.volume = Number(e.target.value);
                el.muted = el.volume === 0;
              }}
            />
          </div>
          <span className="vplayer__time">
            {fmtDuration(Math.floor(time))} / {dur ? fmtDuration(Math.floor(dur)) : "--:--"}
          </span>
          <span className="vplayer__gap" />
          <button
            className="vplayer__rate"
            onClick={() => {
              const r = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
              setRate(r);
              const el = v();
              if (el) el.playbackRate = r;
            }}
            aria-label={`Скорость: ${rate}×`}
          >
            {rate}×
          </button>
          <button onClick={toggleFs} aria-label={fs ? "Выйти из полноэкранного режима" : "На весь экран"}>
            {fs ? I.unfull : I.full}
          </button>
        </div>
      </div>
    </div>
  );
}
