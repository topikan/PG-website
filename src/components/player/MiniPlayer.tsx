"use client";

import Link from "next/link";
import { useEffect } from "react";
import { asset, coverSrc } from "@/lib/asset";
import { useRole } from "../RoleProvider";
import { usePlayer } from "./PlayerProvider";
import { needs } from "@/lib/access";
import { IconBack15, IconClose, IconFwd15, IconMute, IconNext, IconPause, IconPlay, IconVolume } from "../Icons";

export const fmtTime = (s: number) => {
  if (!isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
};

// Мини-плеер внизу экрана: виден на всех страницах, пока что-то играет
export default function MiniPlayer() {
  const p = usePlayer();
  const { role } = useRole();

  useEffect(() => {
    document.body.classList.toggle("has-player", !!p.track);
  }, [p.track]);

  if (!p.track) return null;
  const t = p.track;
  const total = p.duration || 1;
  const pct = Math.min(100, (p.time / total) * 100);
  const previewPct = p.full ? 100 : Math.min(100, (p.limit / total) * 100);

  return (
    <div className="player" role="region" aria-label="Плеер">
      <div className="player__progress">
        {!p.full && <div className="player__preview" style={{ width: `${previewPct}%` }} />}
        <div className="player__fill" style={{ width: `${pct}%` }} />
        <input
          type="range"
          min={0}
          max={total}
          step={1}
          value={p.time}
          onChange={(e) => p.seek(Number(e.target.value))}
          aria-label="Перемотка"
        />
      </div>
      <div className="container player__row">
        <Link href={`/book/${t.workSlug}/?format=audio`} className="player__info">
          {t.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={coverSrc(t.cover)} alt="" className="player__cover" />
          ) : (
            <span className="player__cover player__cover--ph" />
          )}
          <span className="player__text">
            <span className="player__title">{t.title}</span>
            <span className="player__sub">{t.subtitle}</span>
          </span>
        </Link>

        <div className="player__controls">
          <button className="icon-btn hide-xs" onClick={() => p.skip(-15)} aria-label="Назад на 15 секунд">
            <IconBack15 size={24} />
          </button>
          <button className="player__play" onClick={p.toggle} aria-label={p.playing ? "Пауза" : "Слушать"}>
            {p.playing ? <IconPause size={22} /> : <IconPlay size={22} />}
          </button>
          <button className="icon-btn hide-xs" onClick={() => p.skip(15)} aria-label="Вперёд на 15 секунд">
            <IconFwd15 size={24} />
          </button>
          <button className="icon-btn" onClick={p.next} aria-label="Следующая глава">
            <IconNext size={20} />
          </button>
        </div>

        <div className="player__right">
          <span className="player__time">
            {fmtTime(p.time)} / {fmtTime(p.duration)}
          </span>
          {/* громкость: на телефонах её регулируют кнопки телефона, поэтому там ползунка нет */}
          <div className="player__vol">
            <button className="icon-btn" onClick={p.toggleMute} aria-label={p.muted ? "Включить звук" : "Выключить звук"}>
              {p.muted || p.volume === 0 ? <IconMute size={20} /> : <IconVolume size={20} />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={p.muted ? 0 : p.volume}
              onChange={(e) => p.setVolume(Number(e.target.value))}
              aria-label="Громкость"
              style={{ ["--vol" as string]: `${(p.muted ? 0 : p.volume) * 100}%` }}
            />
          </div>
          <button className="player__rate" onClick={p.cycleRate} aria-label="Скорость">
            {p.rate}×
          </button>
          <button className="icon-btn" onClick={p.close} aria-label="Закрыть плеер">
            <IconClose size={20} />
          </button>
        </div>
      </div>

      {p.missing && (
        <div className="player__gate">
          <span>Аудио этой главы скоро появится на сайте.</span>
        </div>
      )}
      {p.previewEnded && (
        <div className="player__gate">
          <span>Ознакомительный фрагмент закончился.</span>
          {needs(role, t.level) === "register" ? (
            <Link href={`/register/?next=${encodeURIComponent(`/book/${t.workSlug}/`)}`} className="btn btn--red btn--sm">
              Зарегистрироваться бесплатно
            </Link>
          ) : (
            <Link href="/subscribe/" className="btn btn--red btn--sm">
              Оформить платную подписку — 3$
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
