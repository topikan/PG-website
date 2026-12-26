"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { coverSrc } from "@/lib/asset";
import { useRole } from "../RoleProvider";
import { usePlayer } from "./PlayerProvider";
import SeekBar from "./SeekBar";
import PlayerSheet from "./PlayerSheet";
import { fmtTime } from "./time";
import { needs } from "@/lib/access";
import { IconBack15, IconChevronUp, IconClose, IconFwd15, IconMute, IconNext, IconPause, IconPlay, IconVolume } from "../Icons";


// Мини-плеер внизу экрана: виден на всех страницах, пока что-то играет
export default function MiniPlayer() {
  const p = usePlayer();
  const { role } = useRole();

  useEffect(() => {
    document.body.classList.toggle("has-player", !!p.track);
  }, [p.track]);

  // развёрнутый плеер; перешли на другую страницу — сворачивается
  const [big, setBig] = useState(false);
  const path = usePathname();
  useEffect(() => setBig(false), [path]);
  useEffect(() => {
    if (!p.track) setBig(false);
  }, [p.track]);

  // клавиши ← → перематывают на 15 секунд (кроме читалки, просмотра фото, видео и полей ввода)
  const pr = useRef(p);
  useEffect(() => {
    pr.current = p;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const cur = pr.current;
      if (!cur.track || cur.missing) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest?.("input:not([data-seek]), textarea, select, [contenteditable='true'], [role='tablist'], .video")) return;
      if (document.querySelector(".rd, .gal, .lbox, .modal, .drawer.is-open")) return;
      if ([...document.querySelectorAll("video")].some((v) => !v.paused && !v.muted)) return;
      e.preventDefault();
      cur.skip(e.key === "ArrowLeft" ? -15 : 15);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!p.track) return null;
  const t = p.track;

  return (
    <>
    {big && <PlayerSheet onClose={() => setBig(false)} />}
    <div className="player" role="region" aria-label="Плеер">
      <SeekBar time={p.time} total={p.duration} limit={p.limit} onSeek={p.seek} />
      <div className="container player__row">
        <Link
          href={`/book/${t.workSlug}/?format=audio`}
          className="player__info"
          onClick={(e) => {
            // на телефоне нажатие на название разворачивает плеер (на страницу книги — из развёрнутого)
            if (!window.matchMedia("(max-width: 640px)").matches) return;
            e.preventDefault();
            setBig(true);
          }}
        >
          {t.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={coverSrc(t.cover)} alt="" className="player__cover" />
          ) : (
            <span className="player__cover player__cover--ph" />
          )}
          <span className="player__text">
            <span className="player__title">{t.title}</span>
            <span className="player__sub">{t.subtitle}</span>
            <span className="player__mtime">
              {fmtTime(p.time)} / {fmtTime(p.duration)}
            </span>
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
          <button className="icon-btn" onClick={() => setBig(true)} aria-label="Развернуть плеер" title="Развернуть плеер">
            <IconChevronUp size={22} />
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
              {role === "pending" ? "Подтвердить почту" : "Зарегистрироваться бесплатно"}
            </Link>
          ) : (
            <Link href="/subscribe/" className="btn btn--red btn--sm">
              Оформить платную подписку — 3$
            </Link>
          )}
        </div>
      )}
    </div>
    </>
  );
}
