"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { rememberFrom } from "@/lib/gate";
import { Fragment, useEffect, useRef, useState } from "react";
import { chName, type Chapter, type Format, type Work } from "@/data/works";
import {
  accessText,
  canOpen,
  isSoon,
  levelOf,
  needs,
  type Level,
} from "@/lib/access";
import { coverSrc } from "@/lib/asset";
import RichText from "../RichText";
import Rich from "../Rich";
import { api } from "@/lib/api";
import { formatStart, mixedName, useFormat, workFormats } from "@/lib/format";
import { asset } from "@/lib/asset";
import { useRole } from "../RoleProvider";
import { usePlayer } from "../player/PlayerProvider";
import { PLACES_EVT } from "@/lib/places";
import { DIRECT_WAIT, directOff, hasMedia, mediaUrl, photoUrls, setDirectOff } from "@/lib/media";
import Gallery from "./Gallery";
import VideoPlayer from "./VideoPlayer";
import {
  IconClose,
  IconHeadphones,
  IconImage,
  IconLock,
  IconPause,
  IconPlay,
  IconText,
} from "../Icons";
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

const unitTitle: Record<string, string> = {
  глава: "Главы",
  рассказ: "Рассказы",
  серия: "Серии",
  эпизод: "Эпизоды",
  выпуск: "Выпуски",
  запись: "Записи",
  страница: "Страницы",
};

export default function Episodes({ work }: { work: Work }) {
  const { role } = useRole();
  const router = useRouter();
  const p = usePlayer();
  const list = work.chapters || [];
  const formats = workFormats(work);
  const [format, setFormat] = useFormat(formats);
  const [modal, setModal] = useState<"register" | null>(null);
  const [video, setVideo] = useState<string | null>(null);
  const [photos, setPhotos] = useState<{ c: Chapter; graphic: boolean } | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  // «Аудио | Видео»: в одном списке и рассказы, и ролики
  const shown = work.mixed
    ? list
    : list.filter((c) => c.formats.includes(format));
  const fmtOf = (c: Chapter): Format =>
    c.formats.includes(format) ? format : c.formats[0];

  // видео: плеер появляется только после нажатия на ролик (просьба автора)
  const current = shown.find((c) => c.slug === video && fmtOf(c) === "video");
  useEffect(() => {
    if (video) stage.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [video]);

  const openGate = (c: Chapter, f: Format = fmtOf(c)) => {
    const n = needs(role, levelOf(work, c, f));
    if (n === "register") return setModal("register");
    if (n !== "subscribe") return;
    rememberFrom({ href: `/book/${work.slug}/`, name: work.title });
    router.push("/subscribe/");
  };

  return (
    <section className="block eps">
      <div className="block__head">
        <h2 className="block__title">{unitTitle[work.unit || "глава"]}</h2>
      </div>

      {/* версии — слева и крупно, чтобы сразу было видно, что их можно переключать */}
      {formats.length > 0 && (
        <div className={`eps__versions ${formats.length > 1 ? "is-multi" : ""}`}>
          <span className="eps__versions-label">
            {formats.length > 1 ? `Есть в ${["двух", "трёх", "четырёх"][formats.length - 2]} версиях:` : "Версия:"}
          </span>
          <FormatTabs
            formats={formats}
            value={format}
            onChange={setFormat}
            always
            labels={work.mixed ? { audio: mixedName(work) } : undefined}
          />
        </div>
      )}

      {format === "audio" && (
        <p className="eps__note">
          <IconHeadphones size={18} /> Все мои аудиофильмы рекомендуется слушать
          в наушниках
        </p>
      )}
      {work.listNote?.trim() && (
        <p className="eps__note eps__note--plain">
          <RichText text={work.listNote} />
        </p>
      )}

      {(format === "video" || work.mixed) && current && (
        <div ref={stage}>
          <VideoStage
            key={current.slug}
            work={work}
            c={current}
            open={canOpen(role, work, current, "video") === "full"}
            onGate={() => openGate(current)}
            onClose={() => setVideo(null)}
          />
        </div>
      )}

      {shown.length === 0 && (
        <p className="eps__empty">
          Скоро здесь появятся первые выпуски. Следите за новостями.
        </p>
      )}

      <ol className="eps__list">
        {shown.map((c, ci) => {
          // заголовок сезона — перед первой записью сезона
          const season =
            c.season && c.season !== shown[ci - 1]?.season ? c.season : null;
          const f = fmtOf(c);
          const level = levelOf(work, c, f);
          const open = canOpen(role, work, c, f) === "full";
          const a0 = accessText(role, level, f, c.label);
          // «Скоро премьера»: подписчику не предлагаем оформить подписку — она у него уже есть
          // «Скоро премьера»: пока не вышло — подписчику не предлагаем оформить подписку, она у него уже есть.
          // Если выйдет в открытый доступ (для гостей или после регистрации) — пишем, как оно откроется (по документам автора)
          const a = !isSoon(c, f)
            ? a0
            : level === "sub"
              ? a0.kind === "open"
                ? { kind: "soon" as const, text: "Откроется после оформления платной ежемесячной подписки" } // та же стандартная надпись, что у всех (просьба автора); глава ещё не вышла — не нажимается
                : a0 // обычная надпись доступа — как у всех (просьба автора)
              : {
                  kind: "soon" as const,
                  text: accessText("guest", level, f, c.label).text,
                  free: true,
                };
          const tag = c.tagBy?.[f] ?? c.tag;
          const playingThis =
            p.track?.workSlug === work.slug && p.track?.chapterSlug === c.slug;
          const isPlaying = playingThis && p.playing;
          const isVideoNow = f === "video" && current?.slug === c.slug;
          // превью ролика: у серий со своей картинкой и у видео в смешанном списке
          const thumb =
            f === "video" && (c.cover || work.mixed)
              ? c.cover || work.cover
              : undefined;

          const icon = !open ? (
            <IconLock size={16} />
          ) : f === "audio" ? (
            isPlaying ? (
              <IconPause size={16} />
            ) : (
              <IconPlay size={16} />
            )
          ) : f === "text" ? (
            <IconText size={16} />
          ) : f === "image" ? (
            <IconImage size={16} />
          ) : (
            <IconPlay size={16} />
          );

          const title = f === "image" && c.gtitle ? c.gtitle : c.title;

          const head = (
            <>
              <span
                className={`eps__icon ${isPlaying || isVideoNow ? "is-on" : ""}`}
              >
                {icon}
              </span>
              {thumb && (
                <span className="eps__thumb" aria-hidden>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={coverSrc(thumb, 600)} alt="" draggable={false} />
                  <span className="eps__thumb-play">
                    {open ? <IconPlay size={14} /> : <IconLock size={14} />}
                  </span>
                </span>
              )}
              <span className="eps__name">
                {c.label && !(f === "image" && c.gtitle) && <span className="eps__label">{c.label}{title ? "." : ""}</span>}{" "}
                {title}
                {thumb && work.mixed && (
                  <span className="eps__kind">видео</span>
                )}
                {tag && <span className="eps__tag">{tag}</span>}
              </span>
              {c.duration && <span className="eps__dur">{c.duration}</span>}
            </>
          );

          // картинки «Графики» и фото к главе — разные наборы: в «Графике» видны только её картинки, в остальных версиях — только фото главы.
          // Исключение — «Аудио | Графика» одним списком: у записи с обеими версиями показываем оба
          const fans: { graphic: boolean; n: number; open: boolean; f: Format }[] = [];
          if (f !== "image" && photoCount(c)) fans.push({ graphic: false, n: photoCount(c), open, f });
          if ((f === "image" || (work.mixed && c.formats.includes("image"))) && graphicCount(c)) fans.push({ graphic: true, n: graphicCount(c), open: canOpen(role, work, c, "image") === "full", f: "image" });

          // главное действие строки
          let main: React.ReactNode;
          if (open && f === "text")
            main = (
              <Link
                href={`/book/${work.slug}/read/?ch=${c.slug}`}
                className="eps__main"
              >
                {head}
              </Link>
            );
          else if (open)
            main = (
              <button
                className="eps__main"
                aria-label={
                  f === "audio"
                    ? isPlaying
                      ? `Пауза: ${c.title}`
                      : `Слушать: ${c.title}`
                    : `Смотреть: ${c.title}`
                }
                onClick={() => {
                  if (f === "audio")
                    return isPlaying ? p.toggle() : p.play(trackOf(work, c));
                  if (f === "image") return setPhotos({ c, graphic: true });
                  setVideo(c.slug);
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
          else if (a.kind === "soon")
            main = <div className="eps__main">{head}</div>;
          else
            main = (
              <button className="eps__main" onClick={() => openGate(c)}>
                {head}
              </button>
            );

          const label =
            a.kind === "soon" ? (
              <span
                className={`acc ${"free" in a ? "acc--register" : "acc--subscribe"}`}
              >
                {a.text}
              </span>
            ) : a.kind === "open" ? (
              <span className="acc acc--open">{a.text}</span>
            ) : a.kind === "paper" ? (
              <Link href={`/shop/${work.slug}/`} className="acc acc--paper">
                {a.text}
              </Link>
            ) : (
              <button
                className={`acc acc--${a.kind}`}
                onClick={() => openGate(c)}
              >
                {a.text}
              </button>
            );

          return (
            <Fragment key={c.slug}>
              {season && <li className="eps__season">{season}</li>}
              <li
                className={`eps__item ${open ? "" : "is-locked"} ${isPlaying || isVideoNow ? "is-current" : ""}`}
              >
                {main}
                {c.info && (
                  <p className="eps__info">
                    {c.info.split("\n").map((line, k) => (
                      <span key={k} className="eps__info-line">
                        <RichText text={line} />
                      </span>
                    ))}
                  </p>
                )}
                {label}
                {fans.map((x) => (
                  <PhotoThumb key={String(x.graphic)} work={work.slug} c={c} n={x.n} graphic={x.graphic} open={x.open} onOpen={() => (x.open ? setPhotos({ c, graphic: x.graphic }) : openGate(c, x.f))} />
                ))}
                {c.note && (
                  <span className="eps__notex">{c.note}</span>
                )}
              </li>
            </Fragment>
          );
        })}
      </ol>

      {format === "audio" && work.soundtrack?.length ? (
        <Soundtrack work={work} onGate={() => setModal("register")} />
      ) : null}

      {modal && <AccessModal initial={modal} onClose={() => setModal(null)} />}
      {photos && (
        <Gallery
          key={`${photos.c.slug}${photos.graphic}`}
          graphic={photos.graphic}
          count={photos.graphic ? graphicCount(photos.c) : photoCount(photos.c)}
          work={work.slug}
          ch={photos.c.slug}
          title={photos.graphic && photos.c.gtitle ? photos.c.gtitle : chName(photos.c)}
          onClose={() => setPhotos(null)}
          // «Графика»: картинки, подпись автора к ним и видео, если оно приложено именно к графике.
          // Текст и видео самой главы сюда не попадают — у них свои версии и свой доступ (просьба автора 25.12.2026)
          before={
            photos.graphic && !photos.c.formats.includes("video") && hasMedia(photos.c, "video") ? (
              <VideoStage work={work} c={photos.c} open bare onGate={() => {}} onClose={() => {}} />
            ) : undefined
          }
          after={photos.graphic && (photos.c.hasGtext || photos.c.gtext?.trim()) ? <GraphicText work={work.slug} ch={photos.c.slug} /> : undefined}
        />
      )}
    </section>
  );
}

// текст на странице «Графики» — под картинками
function GraphicText({ work, ch }: { work: string; ch: string }) {
  const [text, setText] = useState("");
  useEffect(() => {
    let live = true;
    void api<{ texts?: Record<string, string> }>(`texts/?part=graphic&work=${encodeURIComponent(work)}&ch=${encodeURIComponent(ch)}`).then((r) => live && r.ok && setText(r.data.texts?.[ch] || ""));
    return () => {
      live = false;
    };
  }, [work, ch]);
  if (!text) return null;
  return (
    <div className="gal__text">
      <Rich text={text} />
    </div>
  );
}

// сколько фото у главы: посетителям сервер присылает число, админке — сам список
const photoCount = (c: Chapter) => c.photoN || c.photos?.length || 0;
const graphicCount = (c: Chapter) => c.gphotoN || c.gphotos?.length || 0;

// миниатюра первого фото в строке главы (+N, если их несколько); нажатие открывает просмотр
function PhotoThumb({ work, c, n, graphic, open, onOpen }: { work: string; c: Chapter; n: number; graphic: boolean; open: boolean; onOpen: () => void }) {
  // «веер» из первых фото: первое спереди, за ним чуть видны второе и третье. Миниатюры видны всем,
  // открыть фото может только тот, у кого есть доступ к главе (иначе — окно с доступом)
  const [srcs, setSrcs] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    photoUrls(work, c.slug, graphic)
      .then((r) => live && r && setSrcs(r.slice(0, 3).map((x) => x.thumb)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [work, c.slug, open, n, graphic]);
  const shown = srcs.length ? srcs : [""];
  return (
    <button className={`eps__fan ${open ? "" : "is-locked"} n${Math.min(3, Math.max(1, n))}`} onClick={onOpen} aria-label={open ? `Иллюстрации к "${c.title}"` : `Иллюстрации к "${c.title}" — откроются вместе с главой`}>
      {shown
        .map((src, i) =>
          src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} className={`eps__fan-i i${i}`} src={src} alt="" draggable={false} onContextMenu={(e) => e.preventDefault()} />
          ) : (
            <span key={i} className={`eps__fan-i i${i} eps__fan-ph`}>
              <IconImage size={18} />
            </span>
          ),
        )
        .reverse()}
      {!open && (
        <span className="eps__fan-lock" aria-hidden>
          <IconLock size={13} />
        </span>
      )}
    </button>
  );
}

// Официальный саундтрек: открыт всем, даже гостям
// Официальный саундтрек — после бесплатной регистрации (просьба автора 22.12.2026), гостю — окно регистрации
function Soundtrack({ work, onGate }: { work: Work; onGate: () => void }) {
  const p = usePlayer();
  const { role } = useRole();
  const locked = needs(role, "user") !== null;
  const tracks = work.soundtrack || [];
  return (
    <div className="ost">
      <h3 className="ost__title">Официальный саундтрек</h3>
      {work.soundtrackIntro && (
        <p className="ost__intro">{work.soundtrackIntro}</p>
      )}
      <ol className="eps__list">
        {tracks.map((t, i) => {
          const num = String(i + 1).padStart(2, "0");
          const slug = `ost-${num}`;
          const on =
            p.track?.workSlug === work.slug &&
            p.track?.chapterSlug === slug &&
            p.playing;
          return (
            <li key={slug} className={`eps__item ${on ? "is-current" : ""}`}>
              <button
                className="eps__main"
                aria-label={on ? `Пауза: ${t.title}` : `Слушать: ${t.title}`}
                onClick={() =>
                  locked
                    ? onGate()
                    : on
                      ? p.toggle()
                      : p.play({
                          workSlug: work.slug,
                          chapterSlug: slug,
                          title: `${num}. ${t.title}`,
                          subtitle: `Саундтрек "${work.title}" · ${t.author}`,
                          level: "user",
                          cover: work.cover,
                        })
                }
              >
                <span className={`eps__icon ${on ? "is-on" : ""}`}>
                  {locked ? <IconLock size={16} /> : on ? <IconPause size={16} /> : <IconPlay size={16} />}
                </span>
                <span className="eps__name">
                  <span className="eps__label">{num}.</span> {t.title}
                  <span className="ost__author">Автор: {t.author}</span>
                </span>
              </button>
              {locked ? (
                <button type="button" className="acc acc--register" onClick={onGate}>
                  {accessText(role, "user", "audio").text}
                </button>
              ) : (
                <span className="acc acc--open">Открыто для прослушивания</span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// Видео выбранной серии — прямо на странице произведения
function VideoStage({
  work,
  c,
  open,
  onGate,
  onClose,
  bare = false,
}: {
  work: Work;
  c: Chapter;
  open: boolean;
  onGate: () => void;
  onClose: () => void;
  bare?: boolean; // внутри окна «Графики»: заголовок и крестик уже есть у окна
}) {
  const v = useRef<HTMLVideoElement>(null);
  const player = usePlayer();
  const { role } = useRole();

  const a = accessText(role, levelOf(work, c, "video"), "video", c.label);
  // ссылку на видео даёт сервер — только если серия открыта; ссылка временная
  const has = hasMedia(c, "video");
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "none">("idle");
  const tries = useRef(0);
  useEffect(() => {
    setVideoSrc(null);
    tries.current = 0;
    if (!open || !has) return setState("idle");
    let alive = true;
    setState("loading");
    mediaUrl(work.slug, c.slug, "video").then((r) => {
      if (!alive) return;
      setVideoSrc(r?.url || null);
      setState(r ? "idle" : "none");
    });
    return () => {
      alive = false;
    };
  }, [open, has, work.slug, c.slug]);
  // ссылка истекла (долгая пауза) — новая, с того же места
  const refresh = async () => {
    const el = v.current;
    if (!el || tries.current >= 3) return;
    tries.current++;
    const at = el.currentTime;
    const wasPlaying = !el.paused;
    if (el.readyState === 0) setDirectOff(!directOff()); // не открылось совсем — другой путь к файлу
    const r = await mediaUrl(work.slug, c.slug, "video");
    if (!r) return;
    setVideoSrc(r.url);
    requestAnimationFrame(() => {
      const e2 = v.current;
      if (!e2) return;
      const go = () => {
        e2.currentTime = at;
        if (wasPlaying) e2.play().catch(() => {});
      };
      if (e2.readyState >= 1) go();
      else e2.addEventListener("loadedmetadata", go, { once: true });
    });
  };
  // хранилище молчит — у провайдера может быть закрыт его адрес: берём видео через сайт
  const again = useRef(refresh);
  useEffect(() => {
    again.current = refresh;
  });
  useEffect(() => {
    if (!videoSrc || directOff()) return;
    let sec = 0;
    const id = setInterval(() => {
      const el = v.current;
      if (!el || el.readyState > 0) return el && clearInterval(id);
      if (el.networkState === 2 && ++sec >= DIRECT_WAIT) {
        clearInterval(id);
        void again.current();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [videoSrc]);
  return (
    <div className="vstage">
      {!bare && (
        <div className="vstage__head">
          <div className="vstage__title">{chName(c)}</div>
          <button className="vstage__close" onClick={onClose} aria-label="Закрыть видео" title="Закрыть видео">
            <IconClose size={20} />
          </button>
        </div>
      )}
      {open && !videoSrc && state === "loading" ? (
        <div className="video video--locked video--soon">
          <span className="acc acc--soon">Загружаем видео…</span>
        </div>
      ) : open && !videoSrc ? (
        <div
          className="video video--locked video--soon"
          style={c.cover ? { backgroundImage: `linear-gradient(rgba(0,0,0,.6), rgba(0,0,0,.6)), url(${coverSrc(c.cover, 1200)})` } : undefined}
        >
          <span className="acc acc--soon">Видео скоро появится на сайте</span>
        </div>
      ) : open ? (
        <div className="video video--custom">
          <VideoPlayer
            vref={v}
            src={videoSrc!}
            title={chName(c)}
            poster={c.cover ? coverSrc(c.cover, 1200) : undefined}
            onError={refresh}
            onPlaying={() => (tries.current = 0)}
            // включили видео — аудиоплеер на паузу
            onPlay={() => player.playing && player.toggle()}
          />
        </div>
      ) : (
        <button
          className="video video--locked"
          onClick={onGate}
          style={
            c.cover
              ? {
                  backgroundImage: `linear-gradient(rgba(0,0,0,.55), rgba(0,0,0,.55)), url(${coverSrc(c.cover, 1200)})`,
                }
              : undefined
          }
        >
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
  const [ver, setVer] = useState(0); // место пришло с другого устройства
  useEffect(() => {
    const on = () => setVer((x) => x + 1);
    window.addEventListener(PLACES_EVT, on);
    return () => window.removeEventListener(PLACES_EVT, on);
  }, []);
  useEffect(() => {
    try {
      const last = localStorage.getItem(`pg-last:${work.slug}`);
      setLastAudio(chapters.some((c) => c.slug === last) ? last : null);
      const saved = JSON.parse(
        localStorage.getItem(`pg-book:${work.slug}`) || "null",
      );
      setReadStarted(
        !!saved &&
          typeof saved.i === "number" &&
          chapters.some((c) => c.slug === saved.ch),
      );
    } catch {}
  }, [work.slug, p.track, chapters, ver]);

  const openIn = (f: Format) =>
    chapters.filter(
      (c) => c.formats.includes(f) && canOpen(role, work, c, f) === "full",
    );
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
            <button
              key={f}
              className={cls}
              onClick={() =>
                playingHere ? p.toggle() : p.play(trackOf(work, target))
              }
            >
              {playingHere && p.playing ? (
                <IconPause size={18} />
              ) : (
                <IconHeadphones size={18} />
              )}
              {playingHere
                ? p.playing
                  ? "Пауза"
                  : "Продолжить слушать"
                : last
                  ? "Продолжить слушать"
                  : formatStart.audio}
            </button>
          );
        }
        if (f === "text")
          return (
            <Link
              key={f}
              href={
                readStarted
                  ? `/book/${work.slug}/read/`
                  : `/book/${work.slug}/read/?ch=${first.slug}`
              }
              className={cls}
            >
              <IconText size={18} />{" "}
              {readStarted ? "Продолжить чтение" : formatStart.text}
            </Link>
          );
        return (
          <button
            key={f}
            className={cls}
            onClick={() => {
              window.dispatchEvent(
                new CustomEvent("pg-format", { detail: f }),
              );
              document
                .querySelector(".eps")
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            {f === "image" ? <IconImage size={18} /> : <IconPlay size={16} />} {formatStart[f]}
          </button>
        );
      })}
    </div>
  );
}
