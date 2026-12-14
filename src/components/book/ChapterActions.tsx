"use client";

import Link from "next/link";
import type { Chapter, Work } from "@/data/works";
import { hasFullAccess, lockReason, PREVIEW_SECONDS } from "@/lib/access";
import { useRole } from "../RoleProvider";
import { usePlayer } from "../player/PlayerProvider";
import { IconHeadphones, IconLock, IconPause, IconPlay, IconText } from "../Icons";
import { trackOf } from "./ChapterList";
import VideoPlayer from "./VideoPlayer";

// Кнопки «Слушать / Читать / Смотреть» на странице главы с учётом доступа
export default function ChapterActions({ work, chapter }: { work: Work; chapter: Chapter }) {
  const { role } = useRole();
  const p = usePlayer();
  const full = hasFullAccess(role, chapter.access);
  const isThis = p.track?.workSlug === work.slug && p.track?.chapterSlug === chapter.slug;
  const isPlaying = isThis && p.playing;
  const reason = lockReason(role, chapter.access);

  return (
    <div className="actions">
      {chapter.formats.includes("video") && <VideoPlayer full={full} />}

      <div className="actions__row">
        {chapter.formats.includes("audio") && (
          <button
            className="btn btn--red btn--lg"
            onClick={() => (isPlaying ? p.toggle() : p.play(trackOf(work, chapter)))}
          >
            {isPlaying ? <IconPause size={18} /> : <IconHeadphones size={18} />}
            {isPlaying ? "Пауза" : full ? (isThis ? "Продолжить" : "Слушать") : "Слушать фрагмент"}
          </button>
        )}
        {chapter.formats.includes("text") && (
          <Link href="/read/" className="btn btn--ghost btn--lg">
            <IconText size={18} /> {full ? "Читать" : "Читать фрагмент"}
          </Link>
        )}
        {!chapter.formats.includes("audio") && !chapter.formats.includes("text") && !chapter.formats.includes("video") && (
          <span className="actions__note">Формат появится позже</span>
        )}
      </div>

      {!full && (
        <div className="actions__gate">
          <IconLock size={18} />
          <div>
            <b>{reason}.</b> Сейчас доступен ознакомительный фрагмент
            {chapter.formats.includes("audio") ? ` (в прототипе — ${PREVIEW_SECONDS} секунд)` : ""}.
          </div>
          {role === "guest" && chapter.access === "free" ? (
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

export function PlayFromStart({ work }: { work: Work }) {
  const p = usePlayer();
  const first = work.chapters?.find((c) => c.formats.includes("audio"));
  if (!first) return null;
  const playingHere = p.track?.workSlug === work.slug;
  return (
    <button
      className="btn btn--red btn--lg"
      onClick={() => (playingHere ? p.toggle() : p.play(trackOf(work, first)))}
    >
      {playingHere && p.playing ? <IconPause size={18} /> : <IconPlay size={16} />}
      {playingHere ? (p.playing ? "Пауза" : "Продолжить") : "Слушать с начала"}
    </button>
  );
}
