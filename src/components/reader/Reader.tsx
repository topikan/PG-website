"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "@fontsource/pt-serif/400.css";
import "@fontsource/pt-serif/400-italic.css";
import "@fontsource/pt-serif/700.css";
import type { Chapter, Work } from "@/data/works";
import { canOpen, needs, STORY_PREVIEW } from "@/lib/access";
import { PAGE_CHARS } from "@/lib/testText";
import { useRole } from "../RoleProvider";
import { IconChevron, IconClose, IconLock, IconMenu } from "../Icons";

/*
  Читалка главы.
  - Размер шрифта и тема (тёмная / сепия / светлая) запоминаются.
  - Запоминается, где человек остановился; при следующем открытии можно продолжить оттуда.
  - Ознакомительная часть — по правилам автора: две первые главы книг целиком, у рассказов — первые 5 страниц.
  - Защита: текст нельзя выделить, скопировать, вызвать меню или распечатать.
    На сервере добавим невидимую метку пользователя в текст — чтобы было видно, кто слил.
*/

type Theme = "dark" | "sepia" | "light";
const THEMES: { id: Theme; label: string }[] = [
  { id: "dark", label: "Тёмная" },
  { id: "sepia", label: "Сепия" },
  { id: "light", label: "Светлая" },
];
const SIZES = [16, 18, 20, 22, 24, 26];

function loadPrefs(): { size: number; theme: Theme } {
  try {
    const p = JSON.parse(localStorage.getItem("pg-reader") || "{}");
    const size = SIZES.includes(p.size) ? p.size : 19 + 1;
    const theme = THEMES.some((t) => t.id === p.theme) ? p.theme : "dark";
    return { size, theme };
  } catch {
    return { size: 20, theme: "dark" };
  }
}

export default function Reader({ work, chapter, paragraphs }: { work: Work; chapter: Chapter; paragraphs: string[] }) {
  const { role } = useRole();
  const state = canOpen(role, work, chapter);
  const need = needs(role, chapter.access);
  const [size, setSize] = useState(20);
  const [theme, setTheme] = useState<Theme>("dark");
  const [progress, setProgress] = useState(0);
  const [resumeAt, setResumeAt] = useState(0);
  const [toc, setToc] = useState(false);
  const textRef = useRef<HTMLDivElement>(null);
  const posKey = `pg-read:${work.slug}/${chapter.slug}`;

  // что показываем: всё, начало (первые 5 страниц) или ничего
  const shown = useMemo(() => {
    if (state === "locked") return [];
    if (state !== "part") return paragraphs;
    const limit = STORY_PREVIEW.pages * PAGE_CHARS;
    const out: string[] = [];
    let n = 0;
    for (const p of paragraphs) {
      if (n >= limit) break;
      out.push(p);
      n += p.length;
    }
    return out;
  }, [state, paragraphs]);
  const cut = state === "part" && shown.length < paragraphs.length;

  useEffect(() => {
    const p = loadPrefs();
    setSize(p.size);
    setTheme(p.theme);
  }, []);
  const savePrefs = (s: number, t: Theme) => {
    try {
      localStorage.setItem("pg-reader", JSON.stringify({ size: s, theme: t }));
    } catch {}
  };

  // прогресс чтения и сохранение места
  useEffect(() => {
    let t = 0;
    const onScroll = () => {
      const el = textRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight * 0.6;
      const ratio = Math.min(1, Math.max(0, (-r.top + window.innerHeight * 0.3) / Math.max(1, total)));
      setProgress(ratio);
      clearTimeout(t);
      t = window.setTimeout(() => {
        try {
          if (state !== "locked") localStorage.setItem(posKey, ratio.toFixed(3));
        } catch {}
      }, 400);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, [posKey, state, size]);

  useEffect(() => {
    try {
      const v = Number(localStorage.getItem(posKey) || 0);
      if (Number.isFinite(v) && v > 0.03 && v < 0.98) setResumeAt(v);
    } catch {}
  }, [posKey]);

  const resume = useCallback(() => {
    const el = textRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (el.offsetHeight - window.innerHeight * 0.6) * resumeAt - window.innerHeight * 0.3 });
    setResumeAt(0);
  }, [resumeAt]);

  // защита от копирования
  const block = (e: React.SyntheticEvent) => e.preventDefault();

  const textChapters = (work.chapters || []).filter((c) => c.formats.includes("text"));
  const idx = textChapters.findIndex((c) => c.slug === chapter.slug);
  const next = textChapters[idx + 1];
  const prev = textChapters[idx - 1];
  const nextOpen = next && canOpen(role, work, next) !== "locked";
  const bookName = `${work.title}${work.part ? `. ${work.part}` : ""}`;

  return (
    <div className={`reader reader--${theme}`} style={{ ["--reader-size" as string]: `${size}px` }}>
      <div className="reader__bar">
        <div className="reader__progress" style={{ width: `${progress * 100}%` }} />
        <div className="container reader__barrow">
          <Link href={`/book/${work.slug}/${chapter.slug}/?format=text`} className="reader__back" aria-label="К главе">
            <IconChevron dir="left" size={20} />
          </Link>
          <div className="reader__name">
            <span>{chapter.label}. {chapter.title}</span>
            <small>{bookName}</small>
          </div>
          <div className="reader__tools">
            <button className="reader__btn" onClick={() => setToc((v) => !v)} aria-expanded={toc} aria-label="Оглавление">
              <IconMenu size={18} />
            </button>
            <button
              className="reader__btn"
              onClick={() => {
                const s = SIZES[Math.max(0, SIZES.indexOf(size) - 1)];
                setSize(s);
                savePrefs(s, theme);
              }}
              disabled={size === SIZES[0]}
              aria-label="Уменьшить шрифт"
            >
              A−
            </button>
            <button
              className="reader__btn"
              onClick={() => {
                const s = SIZES[Math.min(SIZES.length - 1, SIZES.indexOf(size) + 1)];
                setSize(s);
                savePrefs(s, theme);
              }}
              disabled={size === SIZES[SIZES.length - 1]}
              aria-label="Увеличить шрифт"
            >
              A+
            </button>
            <div className="reader__themes" role="radiogroup" aria-label="Тема">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  role="radio"
                  aria-checked={theme === t.id}
                  aria-label={t.label}
                  title={t.label}
                  className={`reader__theme reader__theme--${t.id} ${theme === t.id ? "is-active" : ""}`}
                  onClick={() => {
                    setTheme(t.id);
                    savePrefs(size, t.id);
                  }}
                />
              ))}
            </div>
            <span className="reader__pct">{Math.round(progress * 100)}%</span>
          </div>
        </div>
      </div>

      {toc && (
        <div className="reader__toc" role="dialog" aria-label="Оглавление">
          <div className="reader__tochead">
            <b>Оглавление</b>
            <button className="icon-btn" onClick={() => setToc(false)} aria-label="Закрыть">
              <IconClose size={18} />
            </button>
          </div>
          <ol>
            {textChapters.map((c) => {
              const locked = canOpen(role, work, c) === "locked";
              return (
                <li key={c.slug} className={c.slug === chapter.slug ? "is-current" : ""}>
                  <Link href={`/book/${work.slug}/${c.slug}/read/`} onClick={() => setToc(false)}>
                    <span>
                      {c.label}. {c.title}
                    </span>
                    {locked && <IconLock size={14} />}
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <div className="container">
        <article className="reader__page">
          <header className="reader__head">
            <div className="reader__kicker">{bookName}</div>
            <h1>{chapter.label}</h1>
            <h2>{chapter.title}</h2>
          </header>

          {resumeAt > 0 && (
            <button className="reader__resume" onClick={resume}>
              Продолжить с места, где остановились ({Math.round(resumeAt * 100)}%)
            </button>
          )}

          {state === "locked" ? (
            <div className="reader__gate">
              <IconLock size={26} />
              <p>
                Эта глава откроется после {need === "register" ? "бесплатной регистрации" : "оформления подписки"}. Для
                ознакомления открыты первые две главы книги.
              </p>
              <Link href={need === "register" ? "/register/" : "/subscribe/"} className="btn btn--red">
                {need === "register" ? "Зарегистрироваться" : "Оформить подписку — 300 ₽"}
              </Link>
            </div>
          ) : (
            <div
              ref={textRef}
              className={`reader__text ${cut ? "is-cut" : ""}`}
              onCopy={block}
              onCut={block}
              onContextMenu={block}
              onDragStart={block}
            >
              {shown.map((p, i) =>
                p === "* * *" ? (
                  <p key={i} className="reader__break" aria-hidden>
                    * * *
                  </p>
                ) : (
                  <p key={i}>{p}</p>
                ),
              )}
            </div>
          )}

          {cut && (
            <div className="reader__gate">
              <p>
                Это первые {STORY_PREVIEW.pages} страниц. Дальше —{" "}
                {need === "register" ? "после бесплатной регистрации" : "по подписке"}.
              </p>
              <Link href={need === "register" ? "/register/" : "/subscribe/"} className="btn btn--red">
                {need === "register" ? "Зарегистрироваться бесплатно" : "Оформить подписку — 300 ₽"}
              </Link>
            </div>
          )}

          {state !== "locked" && !cut && (
            <nav className="reader__nav" aria-label="Соседние главы">
              {prev ? (
                <Link href={`/book/${work.slug}/${prev.slug}/read/`} className="btn btn--ghost">
                  ← {prev.label}
                </Link>
              ) : (
                <span />
              )}
              {next &&
                (nextOpen ? (
                  <Link href={`/book/${work.slug}/${next.slug}/read/`} className="btn btn--red">
                    {next.label} →
                  </Link>
                ) : (
                  <Link href={`/book/${work.slug}/${next.slug}/read/`} className="btn btn--outline">
                    <IconLock size={16} /> {next.label}
                  </Link>
                ))}
            </nav>
          )}
        </article>
      </div>
    </div>
  );
}
