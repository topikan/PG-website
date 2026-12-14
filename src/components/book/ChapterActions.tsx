"use client";

import Link from "next/link";
import type { Chapter, Work } from "@/data/works";
import { canOpen, needs } from "@/lib/access";
import { useRole } from "../RoleProvider";
import { usePlayer } from "../player/PlayerProvider";
import { IconHeadphones, IconLock, IconPause, IconPlay, IconText } from "../Icons";
import { trackOf } from "./ChapterList";
import VideoPlayer from "./VideoPlayer";

// Кнопки «Слушать / Читать / Смотреть» на странице главы — по правилам доступа и фрагментов
export default function ChapterActions({ work, chapter }: { work: Work; chapter: Chapter }) {
  const { role } = useRole();
  const p = usePlayer();
  const state = canOpen(role, work, chapter);
  const isThis = p.track?.workSlug === work.slug && p.track?.chapterSlug === chapter.slug;
  const isPlaying = isThis && p.playing;
  const need = needs(role, chapter.access);
  const open = state === "full" || state === "whole-preview";

  const gateText =
    state === "whole-preview"
      ? "Эта глава открыта для ознакомления целиком."
      : state === "part"
        ? "Сейчас доступно начало: первые 10 минут аудио и первые 5 страниц текста."
        : "Эта глава откроется после " + (need === "register" ? "бесплатной регистрации." : "оформления подписки.");

  return (
    <div className="actions">
      {chapter.formats.includes("video") && <VideoPlayer open={open} />}

      {state !== "locked" && (
        <div className="actions__row">
          {chapter.formats.includes("audio") && (
            <button
              className="btn btn--red btn--lg"
              onClick={() => (isPlaying ? p.toggle() : p.play(trackOf(work, chapter)))}
            >
              {isPlaying ? <IconPause size={18} /> : <IconHeadphones size={18} />}
              {isPlaying ? "Пауза" : state === "part" ? "Слушать начало" : isThis ? "Продолжить" : "Слушать"}
            </button>
          )}
          {chapter.formats.includes("text") && (
            <Link href="/read/" className="btn btn--ghost btn--lg">
              <IconText size={18} /> {state === "part" ? "Читать начало" : "Читать"}
            </Link>
          )}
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
