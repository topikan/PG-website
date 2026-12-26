"use client";

import Link from "next/link";
import Linkify from "../Linkify";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import "@fontsource/pt-serif/400.css";
import "@fontsource/pt-serif/400-italic.css";
import "@fontsource/pt-serif/700.css";
import { chName, type Chapter, type Work } from "@/data/works";
import { canOpen, levelOf, needs } from "@/lib/access";
import { savePlace } from "@/lib/places";
import { useRole } from "../RoleProvider";
import { IconChevron, IconClose, IconLock, IconMenu } from "../Icons";

/*
  Читалка всей книги (полноэкранная, поверх сайта).
  - На экране всегда одна глава (вся книга сразу вешала телефоны на длинных текстах).
    В конце главы перелистывание ведёт в следующую, с первой страницы — назад, на конец предыдущей.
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
  const [cur, setCur] = useState<string | null>(null); // глава, которая сейчас на экране
  const [scrollFrac, setScrollFrac] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 }); // 0 — ещё не измерили
  // «якорь» — номер абзаца, с которого начинается текущая страница.
  // По нему место сохраняется точно, даже если поменялся шрифт, размер окна или режим.
  const keepAnchor = useRef<number | null>(null);
  const startCh = useRef<string | null>(null);
  const toEnd = useRef(false); // перешли назад из следующей главы — открыть на последней странице
  const firstLayout = useRef(true); // самая первая раскладка — восстанавливаем сохранённое место
  const storeKey = `pg-book:${work.slug}`;

  const textChapters = useMemo(() => (work.chapters || []).filter((c) => c.formats.includes("text")), [work]);
  const bookName = `${work.title}${work.part ? `. ${work.part}` : ""}`;

  // Собираем книгу: главы подряд, с учётом доступа
  const blocks = useMemo(() => {
    const out: Block[] = [];
    for (const [i, c] of textChapters.entries()) {
      const level = levelOf(work, c, "text");
      const need = needs(role, level);
      out.push({ kind: "chapter", chapter: c, first: i === 0 });
      if (need) {
        const back = encodeURIComponent(`/book/${work.slug}/read/`);
        out.push({
          kind: "gate",
          locked: true,
          cta: need === "register" ? (role === "pending" ? "Подтвердить почту" : "Зарегистрироваться бесплатно") : need === "subscribe" ? "Оформить платную подписку — 3$" : "Заказать бумажную книгу",
          href: need === "register" ? `/register/?next=${back}` : need === "subscribe" ? "/subscribe/" : `/shop/${work.slug}/`,
          text:
            need === "register"
              ? role === "pending"
                ? "Этот эпизод откроется после подтверждения почты. Код — в письме от сайта, проверьте и папку \"Спам\"."
                : "Этот эпизод откроется после бесплатной регистрации на сайте."
              : need === "subscribe"
                ? "Дальше — после оформления платной ежемесячной подписки."
                : "С этим эпизодом можно ознакомиться только в бумажной версии сборника.",
        });
        break; // дальше закрыто — книга на этом останавливается
      }
      for (const p of texts[c.slug] || []) out.push(p === "* * *" ? { kind: "break" } : { kind: "p", text: p });
    }
    return out;
  }, [textChapters, texts, role, work]);

  // где в книге начинается и кончается каждая глава (номера абзацев общие для всей книги — по ним хранится место)
  const ranges = useMemo(() => {
    const r: { slug: string; start: number; end: number }[] = [];
    blocks.forEach((b, i) => {
      if (b.kind !== "chapter") return;
      if (r.length) r[r.length - 1].end = i;
      r.push({ slug: b.chapter.slug, start: i, end: blocks.length });
    });
    return r;
  }, [blocks]);
  const curIdx = Math.max(0, ranges.findIndex((r) => r.slug === cur));
  const range = ranges[curIdx];
  const visible = range ? blocks.slice(range.start, range.end) : blocks;
  const prevCh = ranges[curIdx - 1];
  const nextCh = ranges[curIdx + 1];

  // какую главу открыть первой: из адреса (?ch=), иначе где остановились, иначе первую
  useEffect(() => {
    if (!ready || cur !== null || !ranges.length) return;
    let saved: string | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(storeKey) || "null")?.ch ?? null;
    } catch {}
    const has = (s: string | null) => !!s && ranges.some((r) => r.slug === s);
    // закрытая глава в адресе — показываем место, где книга останавливается (последняя доступная + замок)
    const want = startCh.current;
    const inBook = want && textChapters.some((c) => c.slug === want);
    setCur(has(want) ? want : inBook ? ranges[ranges.length - 1].slug : has(saved) ? saved : ranges[0].slug);
  }, [ready, cur, ranges, storeKey, textChapters]);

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

  // разбивка главы на страницы: считаем после отрисовки и загрузки шрифтов
  const paginate = useCallback(() => {
    const f = flow.current;
    if (!f || mode !== "pages" || box.w === 0 || cur === null) return;
    const total = Math.max(1, Math.round((f.scrollWidth + GAP) / step));
    setPages(total);
    const pageOfIndex = (i: number) => {
      const el = f.querySelector(`[data-i="${i}"]`);
      return el ? pageOf(el) : 0;
    };
    let target = pageRef.current;
    if (toEnd.current) {
      target = total - 1;
      toEnd.current = false;
    } else if (keepAnchor.current !== null) {
      target = pageOfIndex(keepAnchor.current);
      keepAnchor.current = null;
    } else if (firstLayout.current) {
      // открыли книгу или главу, в которой уже читали, — продолжаем с того места
      let saved: { ch?: string; i?: number } | null = null;
      try {
        saved = JSON.parse(localStorage.getItem(storeKey) || "null");
      } catch {}
      target = saved?.ch === cur && typeof saved.i === "number" ? pageOfIndex(saved.i) : 0;
    }
    firstLayout.current = false;
    startCh.current = null;
    setPage(Math.min(total - 1, Math.max(0, target)));
  }, [mode, step, pageOf, storeKey, box.w, cur]);

  // режим «Прокрутка»: при переходе туда и при смене главы — к нужному абзацу или в начало главы
  useLayoutEffect(() => {
    if (!ready || mode !== "scroll" || cur === null) return;
    let target = keepAnchor.current;
    keepAnchor.current = null;
    if (target === null && firstLayout.current) {
      try {
        const saved = JSON.parse(localStorage.getItem(storeKey) || "null");
        if (saved?.ch === cur && typeof saved.i === "number") target = saved.i;
      } catch {}
    }
    firstLayout.current = false;
    startCh.current = null;
    const el = target !== null ? flow.current?.querySelector(`[data-i="${target}"]`) : null;
    if (el) el.scrollIntoView();
    else if (viewport.current) viewport.current.scrollTop = 0;
  }, [ready, mode, storeKey, cur]);

  useLayoutEffect(() => {
    if (!ready) return;
    let cancelled = false;
    document.fonts.ready.then(() => !cancelled && paginate());
    return () => {
      cancelled = true;
    };
  }, [ready, paginate, size, blocks, box.h, cur]);

  // смена шрифта — сохраняем место в процентах
  const changeSize = (dir: number) => {
    const s = SIZES[Math.min(SIZES.length - 1, Math.max(0, SIZES.indexOf(size) + dir))];
    if (s === size) return;
    keepAnchor.current = currentAnchor();
    setSize(s);
    savePrefs({ size: s });
  };

  const currentChapter = textChapters.find((c) => c.slug === range?.slug) || textChapters[0];

  // запоминаем место
  useEffect(() => {
    if (!ready || mode !== "pages" || !currentChapter) return;
    const t = setTimeout(() => {
      try {
        savePlace(storeKey, JSON.stringify({ ch: currentChapter.slug, i: currentAnchorRef.current() }));
      } catch {}
    }, 300);
    return () => clearTimeout(t);
  }, [page, pages, currentChapter, storeKey, ready, mode]);

  const go = useCallback((p: number) => setPage(Math.min(pagesRef.current - 1, Math.max(0, p))), []);

  // смена главы
  const openChapter = useCallback((slug: string, atEnd = false) => {
    keepAnchor.current = null;
    toEnd.current = atEnd;
    setUndo(null);
    setToc(false);
    if (!atEnd) setPage(0);
    setCur(slug);
  }, []);
  // вперёд/назад на страницу; с края главы — в соседнюю главу
  const nextRef = useRef(() => {});
  const prevRef = useRef(() => {});
  nextRef.current = () => {
    if (pageRef.current < pagesRef.current - 1) go(pageRef.current + 1);
    else if (nextCh) openChapter(nextCh.slug);
  };
  prevRef.current = () => {
    if (pageRef.current > 0) go(pageRef.current - 1);
    else if (prevCh) openChapter(prevCh.slug, true);
  };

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
        nextRef.current();
      }
      if (["ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        prevRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode]);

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
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) return dx < 0 ? nextRef.current() : prevRef.current();
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
      const r = viewport.current!.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      if (x > 0.66) nextRef.current();
      else if (x < 0.34) prevRef.current();
    }
  };

  const toChapter = (slug: string) => {
    setToc(false);
    if (slug !== range?.slug) openChapter(slug);
    else if (mode === "pages") jump(0);
    else if (viewport.current) viewport.current.scrollTop = 0;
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
          <small>{currentChapter ? chName(currentChapter) : "Чтение"}</small>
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
        // тап мимо оглавления закрывает его (на телефоне оно перекрывает кнопку, которой открывалось)
        <div className="rd__tocwrap" onClick={() => setToc(false)}>
        <div className="rd__toc" role="dialog" aria-label="Оглавление" onClick={(e) => e.stopPropagation()}>
          <div className="rd__toc-head">
            <span>Оглавление</span>
            <button className="rd__iconbtn" onClick={() => setToc(false)} aria-label="Закрыть оглавление">
              <IconClose size={18} />
            </button>
          </div>
          <ol>
            {textChapters.map((c) => {
              const locked = canOpen(role, work, c, "text") === "locked";
              const reachable = ranges.some((r) => r.slug === c.slug);
              return (
                <li key={c.slug} className={currentChapter?.slug === c.slug ? "is-current" : ""}>
                  <button onClick={() => reachable && !locked && toChapter(c.slug)} disabled={locked}>
                    <span>
                      {chName(c)}
                    </span>
                    {locked && <IconLock size={14} />}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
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
          const ch = range?.slug;
          clearTimeout(scrollSave.current);
          scrollSave.current = window.setTimeout(() => {
            try {
              if (ch) savePlace(storeKey, JSON.stringify({ ch, i: currentAnchorRef.current() }));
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
            {visible.map((b, k) => {
              const i = (range?.start ?? 0) + k;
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
                    {b.chapter.label && <div className="rd__label">{b.chapter.label}</div>}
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
                  <Linkify text={b.text} />
                </p>
              );
            })}
          </div>
          {mode === "scroll" && nextCh && (
            <button className="btn btn--ghost rd__nextch" onClick={() => openChapter(nextCh.slug)}>
              Следующая: {chName(textChapters.find((c) => c.slug === nextCh.slug)!)} →
            </button>
          )}
        </div>

        {mode === "pages" && (
          <>
            <button
              className="rd__turn rd__turn--prev"
              onClick={() => prevRef.current()}
              disabled={page === 0 && !prevCh}
              aria-label="Предыдущая страница"
            >
              <IconChevron dir="left" size={28} />
            </button>
            <button
              className="rd__turn rd__turn--next"
              onClick={() => nextRef.current()}
              disabled={page >= pages - 1 && !nextCh}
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
