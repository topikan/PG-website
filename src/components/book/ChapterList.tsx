"use client";

import Link from "next/link";
import type { Chapter, Work } from "@/data/works";
import { canOpen, needs } from "@/lib/access";
import { useRole } from "../RoleProvider";
import { usePlayer } from "../player/PlayerProvider";
import { IconLock, IconPause, IconPlay } from "../Icons";

export const trackOf = (w: Work, c: Chapter) => ({
  workSlug: w.slug,
  chapterSlug: c.slug,
  title: `${c.label}. ${c.title}`,
  subtitle: `${w.title}${w.part ? `. ${w.part}` : ""}`,
  access: c.access,
  cover: c.cover || w.cover,
});

// Список глав / рассказов / серий книги
export default function ChapterList({ work, current }: { work: Work; current?: string }) {
  const { role } = useRole();
  const p = usePlayer();
  const list = work.chapters || [];

  return (
    <ol className="chapters">
      {list.map((c) => {
        const state = canOpen(role, work, c);
        const isCurrent = c.slug === current;
        const isPlaying = p.playing && p.track?.workSlug === work.slug && p.track?.chapterSlug === c.slug;
        const audio = c.formats.includes("audio");
        const href = `/book/${work.slug}/${c.slug}/`;
        const need = needs(role, c.access);
        return (
          <li key={c.slug} className={`chapters__item ${isCurrent ? "is-current" : ""} ${state === "locked" ? "is-locked" : ""}`}>
            {state === "locked" ? (
              <Link href={href} className="chapters__play chapters__play--locked" aria-label="Закрыто">
                <IconLock size={16} />
              </Link>
            ) : audio ? (
              <button
                className={`chapters__play ${isPlaying ? "is-playing" : ""}`}
                onClick={() => (isPlaying ? p.toggle() : p.play(trackOf(work, c)))}
                aria-label={isPlaying ? "Пауза" : "Слушать"}
              >
                {isPlaying ? <IconPause size={16} /> : <IconPlay size={16} />}
              </button>
            ) : (
              <Link href={href} className="chapters__play" aria-label="Открыть">
                <IconPlay size={16} />
              </Link>
            )}
            <Link href={href} className="chapters__link">
              <span className="chapters__label">{c.label}</span>
              <span className="chapters__title">{c.title}</span>
            </Link>
            <span className="chapters__meta">
              {state === "whole-preview" && <span className="chapters__free">Открыта для ознакомления</span>}
              {state === "part" && <span className="chapters__lock">Фрагмент: 10 мин · 5 стр.</span>}
              {state === "locked" && (
                <span className="chapters__lock">{need === "register" ? "После регистрации" : "По подписке"}</span>
              )}
              {c.duration && <span className="chapters__dur">{c.duration}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
