"use client";

import Link from "next/link";
import type { Chapter, Work } from "@/data/works";
import { hasFullAccess } from "@/lib/access";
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
        const full = hasFullAccess(role, c.access);
        const isCurrent = c.slug === current;
        const isPlaying = p.playing && p.track?.workSlug === work.slug && p.track?.chapterSlug === c.slug;
        const audio = c.formats.includes("audio");
        return (
          <li key={c.slug} className={`chapters__item ${isCurrent ? "is-current" : ""}`}>
            {audio ? (
              <button
                className={`chapters__play ${isPlaying ? "is-playing" : ""}`}
                onClick={() => (isPlaying ? p.toggle() : p.play(trackOf(work, c)))}
                aria-label={isPlaying ? "Пауза" : full ? "Слушать" : "Слушать фрагмент"}
              >
                {isPlaying ? <IconPause size={16} /> : <IconPlay size={16} />}
              </button>
            ) : (
              <Link href={`/book/${work.slug}/${c.slug}/`} className="chapters__play" aria-label="Смотреть">
                <IconPlay size={16} />
              </Link>
            )}
            <Link href={`/book/${work.slug}/${c.slug}/`} className="chapters__link">
              <span className="chapters__label">{c.label}</span>
              <span className="chapters__title">{c.title}</span>
            </Link>
            <span className="chapters__meta">
              {!full && (
                <span className="chapters__lock" title={c.access === "free" ? "Целиком — после регистрации" : "Целиком — по подписке"}>
                  <IconLock size={15} />
                  {c.access === "free" ? "Фрагмент" : "Фрагмент"}
                </span>
              )}
              {c.access === "free" && <span className="chapters__free">Бесплатно</span>}
              {c.duration && <span className="chapters__dur">{c.duration}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
