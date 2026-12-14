"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import "@fontsource/pt-serif/400.css";
import "@fontsource/pt-serif/400-italic.css";
import "@fontsource/pt-serif/700.css";
import type { Chapter, Work } from "@/data/works";
import { canOpen, needs, STORY_PREVIEW } from "@/lib/access";
import { PAGE_CHARS } from "@/lib/testText";
import { useRole } from "../RoleProvider";
import { IconChevron, IconClose, IconLock, IconMenu } from "../Icons";

/*
  Читалка всей книги (полноэкранная, поверх сайта).
  - Вся книга подряд: главы идут одна за другой, каждая начинается с новой страницы с подзаголовком.
  - Два режима: «Листать» (страницы, как в книге) и «Прокрутка». Выбор запоминается.
  - Листать: стрелки на экране, клик по краю страницы, свайп, клавиши ← →, ползунок страниц внизу.
  - Размер шрифта и тема (тёмная / сепия / светлая) запоминаются; место в книге — тоже.
  - Ознакомительная часть — по правилам автора: две первые главы книги целиком, у рассказов — первые 5 страниц.
    Закрытая глава останавливает книгу с предложением регистрации или подписки.
  - Защита: текст нельзя выделить, скопировать, вызвать меню или распечатать.
*/

type Theme = "dark" | "sepia" | "light";
type Mode = "pages" | "scroll";
const THEMES: { id: Theme; label: string }[] = [
  { id: "dark", label: "Тёмная" },
  { id: "sepia", label: "Сепия" },
  { id: "light", label: "Светлая" },
];
const SIZES = [16, 18, 20, 22, 24, 26];
const GAP = 48;

type Block =
  | { kind: "chapter"; chapter: Chapter; first: boolean }
  | { kind: "p"; text: string }
  | { kind: "break" }
  | { kind: "gate"; text: string; cta: string; href: string; locked: boolean };

function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem("pg-reader") || "{}");
    return {
      size: SIZES.includes(p.size) ? (p.size as number) : 20,
      theme: (THEMES.some((t) => t.id === p.theme) ? p.theme : "dark") as Theme,
      mode: (p.mode === "scroll" ? "scroll" : "pages") as Mode,
    };
  } catch {
    return { size: 20, theme: "dark" as Theme, mode: "pages" as Mode };
  }
}

export default function Reader({ work, texts }: { work: Work; texts: Record<string, string[]> }) {
  const { role } = useRole();
  const router = useRouter();
  const [closing, setClosing] = useState(false);
  const [undo, setUndo] = useState<number | null>(null); // страница, куда можно вернуться после прыжка
  const [size, setSize] = useState(20);
  const [theme, setTheme] = useState<Theme>("dark");
  const [mode, setMode] = useState<Mode>("pages");
  const [ready, setReady] = useState(false);
  const [toc, setToc] = useState(false);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(1);
  const [chapterPages, setChapterPages] = useState<Record<string, number>>({});
  const [scrollFrac, setScrollFrac] = useState(0);
  const [scrollCh, setScrollCh] = useState<string | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 }); // 0 — ещё не измерили
  // «якорь» — номер абзаца, с которого начинается текущая страница.
  // По нему место сохраняется точно, даже если поменялся шрифт, размер окна или режим.
  const keepAnchor = useRef<number | null>(null);
  const startCh = useRef<string | null>(null);
  const storeKey = `pg-book:${work.slug}`;

  const textChapters = useMemo(() => (work.chapters || []).filter((c) => c.formats.includes("text")), [work]);
  const bookName = `${work.title}${work.part ? `. ${work.part}` : ""}`;

  // Собираем книгу: главы подряд, с учётом доступа
  const blocks = useMemo(() => {
    const out: Block[] = [];
    for (const [i, c] of textChapters.entries()) {
      const state = canOpen(role, work, c);
      const need = needs(role, c.access);
      const cta = need === "register" ? "Зарегистрироваться бесплатно" : "Оформить подписку — 300 ₽";
      const href = need === "register" ? `/register/?next=${encodeURIComponent(`/book/${work.slug}/read/`)}` : "/subscribe/";
      out.push({ kind: "chapter", chapter: c, first: i === 0 });
      if (state === "locked") {
        out.push({
          kind: "gate",
          locked: true,
          cta,
          href,
          text: `Дальше книга откроется после ${need === "register" ? "бесплатной регистрации" : "оформления подписки"}. Для ознакомления открыты первые две главы.`,
        });
        break; // дальше закрыто — книга на этом останавливается
      }
      const paras = texts[c.slug] || [];
      let n = 0;
      const limit = state === "part" ? STORY_PREVIEW.pages * PAGE_CHARS : Infinity;
      let cut = false;
      for (const p of paras) {
        if (n >= limit) {
          cut = true;
          break;
        }
        out.push(p === "* * *" ? { kind: "break" } : { kind: "p", text: p });
        n += p.length;
      }
      if (cut)
        out.push({
          kind: "gate",
          locked: false,
          cta,
          href,
          text: `Это первые ${STORY_PREVIEW.pages} страниц. Целиком — ${need === "register" ? "после бесплатной регистрации" : "по подписке"}.`,
        });
    }
    return out;
  }, [textChapters, texts, role, work]);

  // настройки и стартовая глава из адреса (?ch=glava-2)
  useEffect(() => {
    const p = loadPrefs();
    setSize(p.size);
    setTheme(p.theme);
    setMode(p.mode);
    try {
      startCh.current = new URLSearchParams(window.location.search).get("ch");
    } catch {}
    setReady(true);
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  // страницу книги загружаем заранее — тогда закрытие мгновенное даже на медленном интернете
  useEffect(() => {
    router.prefetch(`/book/${work.slug}/`);
  }, [router, work.slug]);

  const close = () => {
    setClosing(true); // читалка исчезает сразу, не дожидаясь загрузки страницы
    document.body.style.overflow = "";
    const fromSite = document.referrer.startsWith(window.location.origin) && window.history.length > 1;
    if (fromSite) router.back();
    else router.push(`/book/${work.slug}/`);
  };

  // прыжок по оглавлению или ползунку — с возможностью вернуться
  const jump = (p: number) => {
    if (Math.abs(p - pageRef.current) > 1) {
      setUndo(pageRef.current);
    }
    go(p);
  };

  const savePrefs = (next: Partial<{ size: number; theme: Theme; mode: Mode }>) => {
    try {
      localStorage.setItem("pg-reader", JSON.stringify({ size, theme, mode, ...next }));
    } catch {}
  };

  // размеры страницы
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const padX = r.width < 640 ? 20 : 48;
      const w = Math.min(680, Math.floor(r.width - padX * 2));
      const h = Math.floor(r.height - (r.height < 400 ? 12 : r.width < 640 ? 28 : 48));
      setBox((b) => {
        if (b.w === w && b.h === h) return b;
        // при изменении окна запоминаем абзац; при самом первом измерении — нечего запоминать
        if (b.w > 0) keepAnchor.current = currentAnchorRef.current();
        return { w, h };
      });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode, ready]); // ready: до монтирования читалки элемента ещё нет

  const pageRef = useRef(0);
  const pagesRef = useRef(1);
  pageRef.current = page;
  pagesRef.current = pages;

  const step = box.w + GAP;
  // страница, на которой находится элемент книги
  const pageOf = useCallback(
    (el: Element) => {
      const f = flow.current!;
      return Math.max(0, Math.round((el.getBoundingClientRect().left - f.getBoundingClientRect().left) / step));
    },
    [step],
  );
  const currentAnchorRef = useRef<() => number>(() => 0);
  // первый абзац, видимый сейчас (для обоих режимов)
  const currentAnchor = useCallback((): number => {
    const f = flow.current;
    if (!f) return 0;
    const kids = Array.from(f.children) as HTMLElement[];
    if (mode === "pages") {
      const k = kids.find((el) => pageOf(el) >= pageRef.current);
      return k ? Number(k.dataset.i) : 0;
    }
    const top = viewport.current!.getBoundingClientRect().top;
    const k = kids.find((el) => el.getBoundingClientRect().bottom > top + 10);
    return k ? Number(k.dataset.i) : 0;
  }, [mode, pageOf]);
  currentAnchorRef.current = currentAnchor;

  // разбивка на страницы: считаем после отрисовки и загрузки шрифтов
  const paginate = useCallback(() => {
    const f = flow.current;
    if (!f || mode !== "pages" || box.w === 0) return;
    const total = Math.max(1, Math.round((f.scrollWidth + GAP) / step));
    const map: Record<string, number> = {};
    f.querySelectorAll<HTMLElement>("[data-ch]").forEach((el) => {
      map[el.dataset.ch!] = pageOf(el);
    });
    setPages(total);
    setChapterPages(map);

    const pageOfIndex = (i: number) => {
      const el = f.querySelector(`[data-i="${i}"]`);
      return el ? pageOf(el) : 0;
    };
    let target = pageRef.current;
    let saved: { ch?: string; i?: number } | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(storeKey) || "null");
    } catch {}
    if (keepAnchor.current !== null) {
      target = pageOfIndex(keepAnchor.current);
      keepAnchor.current = null;
    } else if (startCh.current !== null) {
      // открыли конкретную главу; если в ней уже читали — продолжаем с того места
      const ch = startCh.current;
      startCh.current = null;
      target = map[ch] ?? 0;
      if (saved?.ch === ch && typeof saved.i === "number") target = Math.max(target, pageOfIndex(saved.i));
    } else if (!f.dataset.init && typeof saved?.i === "number") {
      target = pageOfIndex(saved.i);
    }
    f.dataset.init = "1";
    setPage(Math.min(total - 1, Math.max(0, target)));
  }, [mode, step, pageOf, storeKey, box.w]);

  // режим «Прокрутка»: при переходе туда — прокручиваем к нужному абзацу
  useLayoutEffect(() => {
    if (!ready || mode !== "scroll") return;
    const i = keepAnchor.current;
    keepAnchor.current = null;
    let target = i;
    if (target === null) {
      try {
        const saved = JSON.parse(localStorage.getItem(storeKey) || "null");
        if (startCh.current) {
          const el = document.getElementById(`rd-${startCh.current}`);
          startCh.current = null;
          el?.scrollIntoView();
          return;
        }
        if (typeof saved?.i === "number") target = saved.i;
      } catch {}
    }
    if (target !== null) flow.current?.querySelector(`[data-i="${target}"]`)?.scrollIntoView();
  }, [ready, mode, storeKey]);

  useLayoutEffect(() => {
    if (!ready) return;
    let cancelled = false;
    document.fonts.ready.then(() => !cancelled && paginate());
    return () => {
      cancelled = true;
    };
  }, [ready, paginate, size, blocks, box.h]);

  // смена шрифта — сохраняем место в процентах
  const changeSize = (dir: number) => {
    const s = SIZES[Math.min(SIZES.length - 1, Math.max(0, SIZES.indexOf(size) + dir))];
    if (s === size) return;
    keepAnchor.current = currentAnchor();
    setSize(s);
    savePrefs({ size: s });
  };

  const currentChapter = useMemo(() => {
    if (mode === "scroll") return textChapters.find((c) => c.slug === scrollCh) || textChapters[0];
    let cur: string | null = null;
    for (const c of textChapters) if ((chapterPages[c.slug] ?? Infinity) <= page) cur = c.slug;
    return textChapters.find((c) => c.slug === cur) || textChapters[0];
  }, [chapterPages, page, textChapters, mode, scrollCh]);

  // запоминаем место
  useEffect(() => {
    if (!ready || mode !== "pages" || !currentChapter) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(storeKey, JSON.stringify({ ch: currentChapter.slug, i: currentAnchorRef.current() }));
      } catch {}
    }, 300);
    return () => clearTimeout(t);
  }, [page, pages, currentChapter, storeKey, ready, mode]);

  const go = useCallback((p: number) => setPage(Math.min(pagesRef.current - 1, Math.max(0, p))), []);

  // подсказка «Вернуться» живёт 12 секунд
  useEffect(() => {
    if (undo === null) return;
    const t = setTimeout(() => setUndo(null), 12000);
    return () => clearTimeout(t);
  }, [undo]);

  // клавиши
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setToc(false);
      if (mode !== "pages") return;
      if (["ArrowRight", "PageDown", " "].includes(e.key)) {
        e.preventDefault();
        go(pageRef.current + 1);
      }
      if (["ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        go(pageRef.current - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, mode]);

  // свайп и клик по краю страницы
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const scrollSave = useRef(0);
  const onPointerDown = (e: React.PointerEvent) => {
    swipe.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (mode !== "pages" || !swipe.current) return;
    const dx = e.clientX - swipe.current.x;
    const dy = e.clientY - swipe.current.y;
    swipe.current = null;
    if ((e.target as HTMLElement).closest("a,button")) return;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) return go(pageRef.current + (dx < 0 ? 1 : -1));
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
      const r = viewport.current!.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      if (x > 0.66) go(pageRef.current + 1);
      else if (x < 0.34) go(pageRef.current - 1);
    }
  };

  const toChapter = (slug: string) => {
    setToc(false);
    if (mode === "pages") jump(chapterPages[slug] ?? 0);
    else document.getElementById(`rd-${slug}`)?.scrollIntoView({ behavior: "smooth" });
  };

  const block = (e: React.SyntheticEvent) => e.preventDefault();
  const progress = mode === "pages" ? (pages > 1 ? page / (pages - 1) : 1) : scrollFrac;

  // читалка выносится прямо в body — поверх шапки, меню и плеера
  if (!ready || closing) return null;
  return createPortal(
    <div className={`rd rd--${theme} rd--${mode}`} style={{ ["--rd-size" as string]: `${size}px` }}>
      <div className="rd__top">
        <button className="rd__iconbtn" onClick={close} aria-label="Закрыть читалку">
          <IconClose size={20} />
        </button>
        <div className="rd__title">
          <span>{bookName}</span>
          <small>{currentChapter ? `${currentChapter.label}. ${currentChapter.title}` : "Чтение"}</small>
        </div>
        <div className="rd__tools">
          <button className="rd__iconbtn" onClick={() => setToc((v) => !v)} aria-expanded={toc} aria-label="Оглавление">
            <IconMenu size={18} />
          </button>
          <button className="rd__btn" onClick={() => changeSize(-1)} disabled={size === SIZES[0]} aria-label="Уменьшить шрифт">
            A−
          </button>
          <button
            className="rd__btn"
            onClick={() => changeSize(1)}
            disabled={size === SIZES[SIZES.length - 1]}
            aria-label="Увеличить шрифт"
          >
            A+
          </button>
          <div className="rd__themes" role="radiogroup" aria-label="Тема">
            {THEMES.map((t) => (
              <button
                key={t.id}
                role="radio"
                aria-checked={theme === t.id}
                aria-label={t.label}
                title={t.label}
                className={`rd__theme rd__theme--${t.id} ${theme === t.id ? "is-active" : ""}`}
                onClick={() => {
                  setTheme(t.id);
                  savePrefs({ theme: t.id });
                }}
              />
            ))}
          </div>
          <div className="rd__mode" role="radiogroup" aria-label="Режим чтения">
            {(["pages", "scroll"] as Mode[]).map((m) => (
              <button
                key={m}
                role="radio"
                aria-checked={mode === m}
                className={mode === m ? "is-active" : ""}
                onClick={() => {
                  if (m === mode) return;
                  keepAnchor.current = currentAnchor();
                  setMode(m);
                  savePrefs({ mode: m });
                }}
              >
                {m === "pages" ? "Листать" : "Прокрутка"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {toc && (
        <div className="rd__toc" role="dialog" aria-label="Оглавление">
          <ol>
            {textChapters.map((c) => {
              const locked = canOpen(role, work, c) === "locked";
              const reachable = c.slug in chapterPages || mode === "scroll";
              return (
                <li key={c.slug} className={currentChapter?.slug === c.slug ? "is-current" : ""}>
                  <button onClick={() => reachable && !locked && toChapter(c.slug)} disabled={locked}>
                    <span>
                      {c.label}. {c.title}
                    </span>
                    {locked && <IconLock size={14} />}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <div
        ref={viewport}
        className="rd__viewport"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onScroll={(e) => {
          if (mode !== "scroll") return;
          const el = e.currentTarget;
          setScrollFrac(el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight));
          const top = el.getBoundingClientRect().top + 80;
          let cur: string | null = null;
          el.querySelectorAll<HTMLElement>("[data-ch]").forEach((h) => {
            if (h.getBoundingClientRect().top < top) cur = h.dataset.ch!;
          });
          setScrollCh(cur);
          clearTimeout(scrollSave.current);
          scrollSave.current = window.setTimeout(() => {
            try {
              localStorage.setItem(storeKey, JSON.stringify({ ch: cur, i: currentAnchorRef.current() }));
            } catch {}
          }, 400);
        }}
      >
        <div
          className="rd__page"
          style={mode === "pages" ? { width: box.w || "100%", height: box.h || "100%", visibility: box.w ? "visible" : "hidden" } : undefined}
        >
          <div
            ref={flow}
            className="rd__flow"
            style={
              mode === "pages"
                ? {
                    height: box.h || undefined,
                    columnWidth: box.w || undefined,
                    columnGap: GAP,
                    transform: `translateX(${-page * (box.w + GAP)}px)`,
                  }
                : undefined
            }
            onCopy={block}
            onCut={block}
            onContextMenu={block}
            onDragStart={block}
          >
            {blocks.map((b, i) => {
              if (b.kind === "chapter")
                return (
                  <header
                    key={`h-${b.chapter.slug}`}
                    data-i={i}
                    id={`rd-${b.chapter.slug}`}
                    data-ch={b.chapter.slug}
                    className={`rd__chapter ${b.first ? "is-first" : ""}`}
                  >
                    {b.first && <div className="rd__book">{bookName}</div>}
                    <div className="rd__label">{b.chapter.label}</div>
                    <h2>{b.chapter.title}</h2>
                  </header>
                );
              if (b.kind === "break")
                return (
                  <p key={i} data-i={i} className="rd__break" aria-hidden>
                    * * *
                  </p>
                );
              if (b.kind === "gate")
                return (
                  <div key={i} data-i={i} className="rd__gate">
                    <IconLock size={22} />
                    <p>{b.text}</p>
                    <Link href={b.href} className="btn btn--red">
                      {b.cta}
                    </Link>
                  </div>
                );
              return (
                <p key={i} data-i={i}>
                  {b.text}
                </p>
              );
            })}
          </div>
        </div>

        {mode === "pages" && (
          <>
            <button
              className="rd__turn rd__turn--prev"
              onClick={() => go(page - 1)}
              disabled={page === 0}
              aria-label="Предыдущая страница"
            >
              <IconChevron dir="left" size={28} />
            </button>
            <button
              className="rd__turn rd__turn--next"
              onClick={() => go(page + 1)}
              disabled={page >= pages - 1}
              aria-label="Следующая страница"
            >
              <IconChevron size={28} />
            </button>
          </>
        )}
      </div>

      {undo !== null && mode === "pages" && (
        <button
          className="rd__undo"
          onClick={() => {
            go(undo);
            setUndo(null);
          }}
        >
          ← Вернуться на стр. {undo + 1}
        </button>
      )}

      <div className="rd__bottom">
        {mode === "pages" ? (
          <>
            <input
              type="range"
              min={0}
              max={Math.max(0, pages - 1)}
              value={page}
              onChange={(e) => jump(Number(e.target.value))}
              aria-label="Страница"
              style={{ ["--rd-pos" as string]: `${progress * 100}%` }}
            />
            <span className="rd__count">
              {page + 1} из {pages}
            </span>
          </>
        ) : (
          <>
            <div className="rd__bar">
              <div style={{ width: `${progress * 100}%` }} />
            </div>
            <span className="rd__count">{Math.round(progress * 100)}%</span>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
