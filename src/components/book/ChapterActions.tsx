"use client";

import Link from "next/link";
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
            {isPlaying ? "Пауза" : state === "part" ? "Слушать начало" : isThis ? "Продолжить" : "Слушать"}
          </button>
        </div>
      )}
      {state !== "locked" && format === "text" && (
        <div className="actions__row">
          <Link href={`/book/${work.slug}/read/?ch=${chapter.slug}`} className="btn btn--red btn--lg">
            <IconText size={18} /> {state === "part" ? "Читать начало" : "Читать"}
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
            <Link href="/register/" className="btn btn--outline btn--sm">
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

  return (
    <div className="book__actions">
      {formats.map((f, i) => {
        const first = chapters.find((c) => c.formats.includes(f) && canOpen(role, work, c) !== "locked");
        const cls = `btn btn--lg ${i === 0 ? "btn--red" : "btn--ghost"}`;
        if (!first) return null;
        if (f === "audio")
          return (
            <button key={f} className={cls} onClick={() => (playingHere ? p.toggle() : p.play(trackOf(work, first)))}>
              {playingHere && p.playing ? <IconPause size={18} /> : <IconHeadphones size={18} />}
              {playingHere ? (p.playing ? "Пауза" : "Продолжить") : formatStart.audio}
            </button>
          );
        return (
          <Link
            key={f}
            href={f === "text" ? `/book/${work.slug}/read/?ch=${first.slug}` : `/book/${work.slug}/${first.slug}/?format=${f}`}
            className={cls}
          >
            {f === "video" ? <IconPlay size={16} /> : <IconText size={18} />} {formatStart[f]}
          </Link>
        );
      })}
    </div>
  );
}
