"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Chapter, Work } from "@/data/works";
import { canOpen, needs } from "@/lib/access";
import { formatOrder, formatStart, useFormat, workFormats } from "@/lib/format";
import { useRole } from "../RoleProvider";
import { usePlayer } from "../player/PlayerProvider";
import { IconHeadphones, IconLock, IconPause, IconPlay, IconText } from "../Icons";
import { trackOf } from "./ChapterList";
import VideoPlayer from "./VideoPlayer";
import FormatTabs from "./FormatTabs";

// Страница главы: вкладки форматов (если их несколько) и нужный плеер под выбранный формат
export default function ChapterActions({ work, chapter }: { work: Work; chapter: Chapter }) {
  const { role } = useRole();
  const p = usePlayer();
  const state = canOpen(role, work, chapter);
  const isThis = p.track?.workSlug === work.slug && p.track?.chapterSlug === chapter.slug;
  const isPlaying = isThis && p.playing;
  const need = needs(role, chapter.access);
  const open = state === "full" || state === "whole-preview";
  const formats = formatOrder.filter((f) => chapter.formats.includes(f));
  const [format, setFormat] = useFormat(formats);
  const [started, setStarted] = useState({ audio: false, text: false });
  useEffect(() => {
    try {
      const pos = Number(localStorage.getItem(`pg-pos:${work.slug}/${chapter.slug}`) || 0);
      const book = JSON.parse(localStorage.getItem(`pg-book:${work.slug}`) || "null");
      setStarted({ audio: Number.isFinite(pos) && pos > 5, text: book?.ch === chapter.slug && typeof book?.i === "number" });
    } catch {}
  }, [work.slug, chapter.slug]);

  const gateText =
    state === "whole-preview"
      ? "Эта глава открыта для ознакомления целиком."
      : state === "part"
        ? "Сейчас доступно начало: первые 10 минут аудио и первые 5 страниц текста."
        : "Эта глава откроется после " + (need === "register" ? "бесплатной регистрации." : "оформления подписки.");

  return (
    <div className="actions">
      <FormatTabs formats={formats} value={format} onChange={setFormat} />

      {format === "video" && <VideoPlayer open={open} />}

      {state !== "locked" && format === "audio" && (
        <div className="actions__row">
          <button
            className="btn btn--red btn--lg"
            onClick={() => (isPlaying ? p.toggle() : p.play(trackOf(work, chapter)))}
          >
            {isPlaying ? <IconPause size={18} /> : <IconHeadphones size={18} />}
            {isPlaying
              ? "Пауза"
              : state === "part"
                ? "Слушать начало"
                : isThis || started.audio
                  ? "Продолжить слушать"
                  : "Слушать"}
          </button>
        </div>
      )}
      {state !== "locked" && format === "text" && (
        <div className="actions__row">
          <Link href={`/book/${work.slug}/read/?ch=${chapter.slug}`} className="btn btn--red btn--lg">
            <IconText size={18} /> {state === "part" ? "Читать начало" : started.text ? "Продолжить чтение" : "Читать"}
          </Link>
        </div>
      )}

      {state !== "full" && (
        <div className="actions__gate">
          <IconLock size={18} />
          <div>
            {gateText}{" "}
            {need === "register"
              ? "Зарегистрируйтесь бесплатно, чтобы получить всё бесплатное целиком."
              : "Всё творчество целиком — по подписке."}
          </div>
          {need === "register" ? (
            <Link href={`/register/?next=${encodeURIComponent(`/book/${work.slug}/${chapter.slug}/`)}`} className="btn btn--outline btn--sm">
              Регистрация
            </Link>
          ) : (
            <Link href="/subscribe/" className="btn btn--outline btn--sm">
              Подписка — 300 ₽
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

// Кнопки на странице книги: сразу выбрать формат — «Слушать / Смотреть / Читать с начала».
// Каждая ведёт к первой главе, где этот формат есть.
export function StartButtons({ work }: { work: Work }) {
  const p = usePlayer();
  const { role } = useRole();
  const formats = workFormats(work);
  const chapters = work.chapters || [];
  const playingHere = p.track?.workSlug === work.slug;
  // уже начинали? — тогда «Продолжить», а не «с начала»
  const [lastAudio, setLastAudio] = useState<string | null>(null);
  const [readStarted, setReadStarted] = useState(false);
  useEffect(() => {
    try {
      const last = localStorage.getItem(`pg-last:${work.slug}`);
      setLastAudio(chapters.some((c) => c.slug === last) ? last : null);
      const saved = JSON.parse(localStorage.getItem(`pg-book:${work.slug}`) || "null");
      setReadStarted(!!saved && typeof saved.i === "number" && chapters.some((c) => c.slug === saved.ch));
    } catch {}
  }, [work.slug, p.track, chapters]);

  return (
    <div className="book__actions">
      {formats.map((f, i) => {
        const first = chapters.find((c) => c.formats.includes(f) && canOpen(role, work, c) !== "locked");
        const cls = `btn btn--lg ${i === 0 ? "btn--red" : "btn--ghost"}`;
        if (!first) return null;
        if (f === "audio") {
          const last = chapters.find((c) => c.slug === lastAudio && canOpen(role, work, c) !== "locked");
          const target = last || first;
          return (
            <button key={f} className={cls} onClick={() => (playingHere ? p.toggle() : p.play(trackOf(work, target)))}>
              {playingHere && p.playing ? <IconPause size={18} /> : <IconHeadphones size={18} />}
              {playingHere ? (p.playing ? "Пауза" : "Продолжить слушать") : last ? "Продолжить слушать" : formatStart.audio}
            </button>
          );
        }
        if (f === "text")
          return (
            <Link
              key={f}
              href={readStarted ? `/book/${work.slug}/read/` : `/book/${work.slug}/read/?ch=${first.slug}`}
              className={cls}
            >
              <IconText size={18} /> {readStarted ? "Продолжить чтение" : formatStart.text}
            </Link>
          );
        return (
          <Link key={f} href={`/book/${work.slug}/${first.slug}/?format=${f}`} className={cls}>
            <IconPlay size={16} /> {formatStart[f]}
          </Link>
        );
      })}
    </div>
  );
}
