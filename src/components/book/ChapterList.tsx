"use client";

import Link from "next/link";
import type { Chapter, Format, Work } from "@/data/works";
import { canOpen, needs } from "@/lib/access";
import { formatName, useFormat, workFormats } from "@/lib/format";
import { useRole } from "../RoleProvider";
import { usePlayer } from "../player/PlayerProvider";
import { IconLock, IconPause, IconPlay } from "../Icons";
import FormatTabs, { formatIcon } from "./FormatTabs";

export const trackOf = (w: Work, c: Chapter) => ({
  workSlug: w.slug,
  chapterSlug: c.slug,
  title: `${c.label}. ${c.title}`,
  subtitle: `${w.title}${w.part ? `. ${w.part}` : ""}`,
  access: c.access,
  cover: c.cover || w.cover,
});

const noFormat: Record<Format, string> = { audio: "Нет аудио", text: "Нет текста", video: "Нет видео" };

// Список глав / рассказов / серий. Сверху — выбор формата; у каждой главы видно, какие форматы у неё есть.
export default function ChapterList({ work, current, title }: { work: Work; current?: string; title: string }) {
  const { role } = useRole();
  const p = usePlayer();
  const list = work.chapters || [];
  const formats = workFormats(work);
  const [format, setFormat] = useFormat(formats);

  return (
    <section className="block">
      <div className="block__head">
        <h2 className="block__title">{title}</h2>
        <FormatTabs formats={formats} value={format} onChange={setFormat} />
      </div>
      <ol className="chapters">
        {list.map((c) => {
          const state = canOpen(role, work, c);
          const isCurrent = c.slug === current;
          const has = c.formats.includes(format);
          const isPlaying = p.playing && p.track?.workSlug === work.slug && p.track?.chapterSlug === c.slug;
          const href = `/book/${work.slug}/${c.slug}/?format=${has ? format : c.formats[0]}`;
          const need = needs(role, c.access);

          let action: React.ReactNode;
          if (state === "locked")
            action = (
              <Link href={href} className="chapters__play chapters__play--locked" aria-label="Закрыто">
                <IconLock size={16} />
              </Link>
            );
          else if (!has)
            action = (
              <span className="chapters__play chapters__play--none" aria-label={noFormat[format]}>
                —
              </span>
            );
          else if (format === "audio")
            action = (
              <button
                className={`chapters__play ${isPlaying ? "is-playing" : ""}`}
                onClick={() => (isPlaying ? p.toggle() : p.play(trackOf(work, c)))}
                aria-label={isPlaying ? "Пауза" : "Слушать"}
              >
                {isPlaying ? <IconPause size={16} /> : <IconPlay size={16} />}
              </button>
            );
          else
            action = (
              <Link
                href={format === "text" ? `/book/${work.slug}/read/?ch=${c.slug}` : href}
                className="chapters__play"
                aria-label={format === "video" ? "Смотреть" : "Читать"}
              >
                {formatIcon(format)}
              </Link>
            );

          return (
            <li
              key={c.slug}
              className={`chapters__item ${isCurrent ? "is-current" : ""} ${state === "locked" ? "is-locked" : ""} ${
                !has ? "is-dim" : ""
              }`}
            >
              {action}
              <Link href={href} className="chapters__link">
                <span className="chapters__label">{c.label}</span>
                <span className="chapters__title">{c.title}</span>
              </Link>
              <span className="chapters__meta">
                <span className="chapters__formats" aria-label="Форматы главы">
                  {c.formats.map((f) => (
                    <span key={f} className={f === format ? "is-on" : ""} title={formatName[f]}>
                      {formatIcon(f, 14)}
                    </span>
                  ))}
                </span>
                {!has && <span className="chapters__none">{noFormat[format]}</span>}
                {has && state === "whole-preview" && <span className="chapters__free">Открыта для ознакомления</span>}
                {has && state === "part" && <span className="chapters__lock">Фрагмент: 10 мин · 5 стр.</span>}
                {has && state === "locked" && (
                  <span className="chapters__lock">{need === "register" ? "После регистрации" : "По подписке"}</span>
                )}
                {c.duration && <span className="chapters__dur">{c.duration}</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
