"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { chName, type Chapter, type Format, type Work } from "@/data/works";
import { accessText, canOpen, levelOf, needs, type Level } from "@/lib/access";
import { formatStart, useFormat, workFormats } from "@/lib/format";
import { asset } from "@/lib/asset";
import { useRole } from "../RoleProvider";
import { usePlayer } from "../player/PlayerProvider";
import { IconHeadphones, IconLock, IconPause, IconPlay, IconText } from "../Icons";
import AccessModal from "../auth/AccessModal";
import FormatTabs from "./FormatTabs";

/*
  Всё о произведении на одной странице (отдельных страниц глав нет):
  выбор версии (текст / аудио / видео), список эпизодов и под каждым — кому он открыт.
  Надписи доступа нажимаются целиком: регистрация / подписка → окно входа и подписки,
  бумажная версия → страница книги в магазине.
*/

export const trackOf = (w: Work, c: Chapter) => ({
  workSlug: w.slug,
  chapterSlug: c.slug,
  title: chName(c),
  subtitle: `${w.title}${w.part ? `. ${w.part}` : ""}`,
  level: levelOf(w, c, "audio") as Level,
  cover: c.cover || w.cover,
});

const unitTitle: Record<string, string> = { глава: "Главы", рассказ: "Рассказы", серия: "Серии", эпизод: "Эпизоды" };

export default function Episodes({ work }: { work: Work }) {
  const { role } = useRole();
  const p = usePlayer();
  const list = work.chapters || [];
  const formats = workFormats(work);
  const [format, setFormat] = useFormat(formats);
  const [modal, setModal] = useState<"register" | "subscribe" | null>(null);
  const [video, setVideo] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const shown = list.filter((c) => c.formats.includes(format));

  // видео: по умолчанию — первая открытая серия
  const firstOpenVideo = shown.find((c) => canOpen(role, work, c, "video") === "full");
  const current = shown.find((c) => c.slug === video) || firstOpenVideo || shown[0];

  const openGate = (c: Chapter) => {
    const n = needs(role, levelOf(work, c, format));
    if (n === "register" || n === "subscribe") setModal(n);
  };

  return (
    <section className="block eps">
      <div className="block__head">
        <h2 className="block__title">{unitTitle[work.unit || "глава"]}</h2>
      </div>

      {/* версии — слева и крупно, чтобы сразу было видно, что их можно переключать */}
      {formats.length > 1 && (
        <div className="eps__versions">
          <span className="eps__versions-label">Версия:</span>
          <FormatTabs formats={formats} value={format} onChange={setFormat} />
        </div>
      )}

      {format === "audio" && (
        <p className="eps__note">
          <IconHeadphones size={18} /> Все мои аудиофильмы рекомендуется слушать в наушниках
        </p>
      )}

      {format === "video" && current && (
        <div ref={stage}>
          <VideoStage key={current.slug} work={work} c={current} open={canOpen(role, work, current, "video") === "full"} onGate={() => openGate(current)} />
        </div>
      )}

      <ol className="eps__list">
        {shown.map((c) => {
          const level = levelOf(work, c, format);
          const open = canOpen(role, work, c, format) === "full";
          const a0 = accessText(role, level, format, c.label);
          // «Скоро премьера»: подписчику не предлагаем оформить подписку — она у него уже есть
          const a = c.soon && a0.kind === "open" ? { kind: "soon" as const, text: "Скоро премьера — сразу откроется для платных подписчиков" } : a0;
          const playingThis = p.track?.workSlug === work.slug && p.track?.chapterSlug === c.slug;
          const isPlaying = playingThis && p.playing;
          const isVideoNow = format === "video" && current?.slug === c.slug;

          const icon = !open ? (
            <IconLock size={16} />
          ) : format === "audio" ? (
            isPlaying ? <IconPause size={16} /> : <IconPlay size={16} />
          ) : format === "text" ? (
            <IconText size={16} />
          ) : (
            <IconPlay size={16} />
          );

          const head = (
            <>
              <span className={`eps__icon ${isPlaying || isVideoNow ? "is-on" : ""}`}>{icon}</span>
              <span className="eps__name">
                {c.label && <span className="eps__label">{c.label}.</span>} {c.title}
                {c.tag && <span className="eps__tag">{c.tag}</span>}
              </span>
              {c.duration && <span className="eps__dur">{c.duration}</span>}
            </>
          );

          // главное действие строки
          let main: React.ReactNode;
          if (open && format === "text")
            main = (
              <Link href={`/book/${work.slug}/read/?ch=${c.slug}`} className="eps__main">
                {head}
              </Link>
            );
          else if (open)
            main = (
              <button
                className="eps__main"
                aria-label={format === "audio" ? (isPlaying ? `Пауза: ${c.title}` : `Слушать: ${c.title}`) : `Смотреть: ${c.title}`}
                onClick={() => {
                  if (format === "audio") return isPlaying ? p.toggle() : p.play(trackOf(work, c));
                  setVideo(c.slug);
                  stage.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                }}
              >
                {head}
              </button>
            );
          else if (a.kind === "paper")
            main = (
              <Link href={`/shop/${work.slug}/`} className="eps__main">
                {head}
              </Link>
            );
          else if (a.kind === "soon") main = <div className="eps__main">{head}</div>;
          else
            main = (
              <button className="eps__main" onClick={() => openGate(c)}>
                {head}
              </button>
            );

          const label =
            a.kind === "soon" ? (
              <span className="acc acc--subscribe">{a.text}</span>
            ) : a.kind === "open" ? (
              <span className="acc acc--open">{a.text}</span>
            ) : a.kind === "paper" ? (
              <Link href={`/shop/${work.slug}/`} className="acc acc--paper">
                {a.text}
              </Link>
            ) : (
              <button className={`acc acc--${a.kind}`} onClick={() => openGate(c)}>
                {a.text}
              </button>
            );

          return (
            <li key={c.slug} className={`eps__item ${open ? "" : "is-locked"} ${isPlaying || isVideoNow ? "is-current" : ""}`}>
              {main}
              {label}
              {!open && c.note && <span className="eps__notex">{c.note}</span>}
            </li>
          );
        })}
      </ol>

      {modal && <AccessModal initial={modal} onClose={() => setModal(null)} />}
    </section>
  );
}

// Видео выбранной серии — прямо на странице произведения
function VideoStage({ work, c, open, onGate }: { work: Work; c: Chapter; open: boolean; onGate: () => void }) {
  const v = useRef<HTMLVideoElement>(null);
  const player = usePlayer();
  const { role } = useRole();
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    // включили видео — аудиоплеер на паузу
    const onPlay = () => player.playing && player.toggle();
    el.addEventListener("play", onPlay);
    return () => el.removeEventListener("play", onPlay);
  }, [player]);

  const a = accessText(role, levelOf(work, c, "video"), "video", c.label);
  return (
    <div className="vstage">
      <div className="vstage__title">
        {chName(c)}
      </div>
      {open ? (
        <div className="video">
          <video
            ref={v}
            src={asset("/media/test-video.mp4")}
            controls
            controlsList="nodownload noplaybackrate"
            disablePictureInPicture
            playsInline
            preload="metadata"
            onContextMenu={(e) => e.preventDefault()}
          />
        </div>
      ) : (
        <button className="video video--locked" onClick={onGate}>
          <IconLock size={34} />
          <span>{a.text}</span>
        </button>
      )}
    </div>
  );
}

// Кнопки вверху страницы: «Слушать / Читать / Смотреть с начала» или «Продолжить».
export function StartButtons({ work }: { work: Work }) {
  const p = usePlayer();
  const { role } = useRole();
  const formats = workFormats(work);
  const chapters = work.chapters || [];
  const playingHere = p.track?.workSlug === work.slug;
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

  const openIn = (f: Format) => chapters.filter((c) => c.formats.includes(f) && canOpen(role, work, c, f) === "full");
  const buttons = formats
    .map((f) => ({ f, first: openIn(f)[0] }))
    .filter((x) => x.first);
  if (!buttons.length) return null;

  return (
    <div className="book__actions">
      {buttons.map(({ f, first }, i) => {
        const cls = `btn btn--lg ${i === 0 ? "btn--red" : "btn--ghost"}`;
        if (f === "audio") {
          const last = openIn("audio").find((c) => c.slug === lastAudio);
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
            <Link key={f} href={readStarted ? `/book/${work.slug}/read/` : `/book/${work.slug}/read/?ch=${first.slug}`} className={cls}>
              <IconText size={18} /> {readStarted ? "Продолжить чтение" : formatStart.text}
            </Link>
          );
        return (
          <button
            key={f}
            className={cls}
            onClick={() => {
              window.dispatchEvent(new CustomEvent("pg-format", { detail: "video" }));
              document.querySelector(".eps")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            <IconPlay size={16} /> {formatStart.video}
          </button>
        );
      })}
    </div>
  );
}
