"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { chName, type Chapter, type Format, type Work } from "@/data/works";
import type { Level } from "@/lib/access";
import { allWorks, isCustomCatalog, resetCatalog, saveCatalog } from "@/lib/catalog";
import { resizeImage, slugify } from "@/lib/image";
import { Cover } from "../WorkCard";
import { IconChevron, IconClose, IconUpload } from "../Icons";

/*
  Произведения в админке: добавить, изменить, удалить, порядок на главной, черновик.
  Внутри книги — главы / рассказы / эпизоды / серии: название, версии, доступ, файлы, текст.
  Новая книга или глава сама попадает в слайдер «Новинки» (см. Баннеры).
*/

const LEVELS: [Level, string][] = [
  ["guest", "Всем"],
  ["user", "Регистрация"],
  ["sub", "Подписка"],
  ["paper", "Только бумага"],
];
const FORMATS: [Format, string][] = [
  ["text", "Текст"],
  ["audio", "Аудио"],
  ["video", "Видео"],
];
const UNITS: [string, string, string][] = [
  // единица, как называется во множественном, метка
  ["глава", "Главы", "Глава"],
  ["эпизод", "Эпизоды", "Эпизод"],
  ["рассказ", "Рассказы", "Рассказ"],
  ["серия", "Серии", "Серия"],
];
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX"];

const name = (w: Work) => `${w.title}${w.part ? ` (${w.part.toLowerCase()})` : ""}`;
const blank = (): Work => ({
  slug: "",
  title: "",
  short: "",
  formats: ["audio"],
  access: "free",
  tint: "#2a2020",
  unit: "глава",
  chapters: [],
});

export default function WorksEditor() {
  const [list, setList] = useState<Work[]>([]);
  const [edit, setEdit] = useState<Work | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [del, setDel] = useState<string | null>(null);
  const [custom, setCustom] = useState(false);

  useEffect(() => {
    setList(allWorks());
    setCustom(isCustomCatalog());
  }, []);

  const commit = (next: Work[]) => {
    saveCatalog(next);
    setList(next);
    setCustom(true);
  };

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    commit(next);
  };

  if (edit)
    return (
      <Editor
        key={edit.slug || "new"}
        work={edit}
        isNew={isNew}
        taken={list.filter((w) => w !== edit).map((w) => w.slug)}
        series={[...new Set(list.map((w) => w.series).filter(Boolean))] as string[]}
        onCancel={() => setEdit(null)}
        onSave={(w) => {
          const next = isNew ? [{ ...w, addedAt: Date.now() }, ...list] : list.map((x) => (x === edit ? w : x));
          commit(next);
          setEdit(null);
        }}
      />
    );

  return (
    <section className="cab__sec">
      <div className="adm__head">
        <h2 className="cab__h">Произведения</h2>
        <button
          className="btn btn--red btn--sm"
          onClick={() => {
            setIsNew(true);
            setEdit(blank());
          }}
        >
          + Добавить произведение
        </button>
      </div>
      <p className="cab__hint">
        Порядок здесь — это порядок на главной. Новая книга или глава сама появится в слайдере &quot;Новинки&quot; в шапке. &quot;Черновик&quot; — на сайте не видно, можно спокойно доделать.
      </p>
      <ol className="aworks">
        {list.map((w, i) => (
          <li key={w.slug} className={`awork ${w.draft ? "is-draft" : ""}`}>
            <div className="awork__row">
              <span className="awork__n">{i + 1}</span>
              <span className="awork__thumb">
                <Cover work={w} />
              </span>
              <button
                className="awork__name"
                onClick={() => {
                  setIsNew(false);
                  setEdit(w);
                }}
              >
                {name(w)}
                {w.adult && <span className="awork__tag">18+</span>}
                {w.draft && <span className="awork__tag awork__tag--ed">черновик</span>}
                <span className="awork__sub">
                  {w.chapters?.length || 0} · {w.formats.map((f) => FORMATS.find((x) => x[0] === f)?.[1]).join(", ")}
                </span>
              </button>
              <div className="awork__move">
                <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Выше">
                  <IconChevron dir="up" size={18} />
                </button>
                <button onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="Ниже">
                  <IconChevron dir="down" size={18} />
                </button>
              </div>
            </div>
            <div className="awork__acts">
              <button
                onClick={() => {
                  setIsNew(false);
                  setEdit(w);
                }}
              >
                Изменить
              </button>
              <Link href={`/book/${w.slug}/`}>Открыть на сайте</Link>
              <button onClick={() => commit(list.map((x) => (x === w ? { ...x, draft: !x.draft } : x)))}>{w.draft ? "Опубликовать" : "В черновик"}</button>
              {del === w.slug ? (
                <span className="cmt__confirm">
                  Удалить &quot;{name(w)}&quot; с сайта?{" "}
                  <button className="is-danger" onClick={() => (commit(list.filter((x) => x !== w)), setDel(null))}>
                    Да, удалить
                  </button>{" "}
                  <button onClick={() => setDel(null)}>Нет</button>
                </span>
              ) : (
                <button className="is-danger" onClick={() => setDel(w.slug)}>
                  Удалить
                </button>
              )}
            </div>
          </li>
        ))}
      </ol>
      {custom && (
        <button
          className="btn btn--ghost btn--sm"
          onClick={() => {
            if (!confirm("Вернуть каталог, как в документах автора? Все правки из админки пропадут.")) return;
            resetCatalog();
            setList(allWorks());
            setCustom(false);
          }}
        >
          Сбросить все правки каталога
        </button>
      )}
    </section>
  );
}

function Editor({
  work,
  isNew,
  taken,
  series,
  onCancel,
  onSave,
}: {
  work: Work;
  isNew: boolean;
  taken: string[];
  series: string[];
  onCancel: () => void;
  onSave: (w: Work) => void;
}) {
  const [w, setW] = useState<Work>(() => JSON.parse(JSON.stringify(work)));
  const [about, setAbout] = useState((work.about || (work.annotation ? [work.annotation] : [])).join("\n\n"));
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [err, setErr] = useState<string | null>(null);
  const [coverErr, setCoverErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const set = (p: Partial<Work>) => setW((x) => ({ ...x, ...p }));
  const chapters = w.chapters || [];
  const unit = UNITS.find((u) => u[0] === (w.unit || "глава")) || UNITS[0];

  useEffect(() => {
    top.current?.scrollIntoView({ block: "start" });
  }, []);

  // адрес страницы придумывается сам из названия
  useEffect(() => {
    if (!slugTouched) set({ slug: slugify(`${w.title} ${w.part || ""}`) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w.title, w.part, slugTouched]);

  const setCh = (i: number, p: Partial<Chapter>) => set({ chapters: chapters.map((c, k) => (k === i ? { ...c, ...p } : c)) });
  const addCh = () => {
    const n = chapters.filter((c) => c.label).length + 1;
    // «новые сверху» и без номеров (как в «Послесловии») — новая часть без номера, наверх списка
    const noNums = !!w.newestFirst && chapters.length > 0 && !chapters.some((c) => c.label);
    const label = noNums ? "" : unit[0] === "эпизод" ? `Эпизод ${ROMAN[n - 1] || n}` : unit[0] === "рассказ" ? "Рассказ" : `${unit[2]} ${n}`;
    let slug = `${slugify(unit[0])}-${noNums ? chapters.length + 1 : n}`;
    while (chapters.some((c) => c.slug === slug)) slug += "-2";
    const open = Object.fromEntries(w.formats.map((f) => [f, "user" as Level]));
    const c: Chapter = { slug, label, title: "", annotation: "", formats: [...w.formats], access: "free", open, addedAt: Date.now() };
    set({ chapters: w.newestFirst ? [c, ...chapters] : [...chapters, c] });
    setOpen(slug);
  };
  const moveCh = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= chapters.length) return;
    const next = [...chapters];
    [next[i], next[j]] = [next[j], next[i]];
    set({ chapters: next });
  };

  const save = () => {
    const title = w.title.trim();
    if (!title) return setErr("Напишите название");
    const slug = slugify(w.slug);
    if (taken.includes(slug)) return setErr("Такой адрес уже занят другой книгой — поменяйте \"Адрес страницы\"");
    if (!w.formats.length) return setErr("Отметьте хотя бы одну версию: текст, аудио или видео");
    if (chapters.some((c) => !c.title.trim() && !c.label.trim())) return setErr("У каждой главы должно быть название или номер");
    const paragraphs = about
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);
    onSave({
      ...w,
      slug,
      title,
      part: w.part?.trim() || undefined,
      series: w.series?.trim() || undefined,
      authors: w.authors?.trim() || undefined,
      short: w.short.trim(),
      about: paragraphs.length ? paragraphs : undefined,
      annotation: undefined,
      notice: w.notice?.trim() || undefined,
      warning: w.adult ? w.warning?.trim() || undefined : undefined,
      chapters: chapters.map((c) => ({
        ...c,
        title: c.title.trim(),
        // версии главы — только из тех, что есть у книги
        formats: c.formats.filter((f) => w.formats.includes(f)),
        tag: c.tag?.trim() || undefined,
        note: c.note?.trim() || undefined,
        duration: c.duration?.trim() || undefined,
      })),
    });
  };

  return (
    <section className="cab__sec aed" ref={top}>
      <div className="adm__head">
        <h2 className="cab__h">{isNew ? "Новое произведение" : `Изменить: ${name(work)}`}</h2>
        <button className="btn btn--ghost btn--sm" onClick={onCancel}>
          ← К списку
        </button>
      </div>

      <div className="aed__grid">
        <div className="aed__cover">
          <div className="aed__coverbox">
            <Cover work={w} large />
          </div>
          <label className="btn btn--ghost btn--sm aed__upload">
            <IconUpload size={16} /> {w.cover ? "Сменить обложку" : "Загрузить обложку"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  setCoverErr(null);
                  set({ cover: await resizeImage(f, 600, 900) });
                } catch (x) {
                  setCoverErr((x as Error).message);
                }
              }}
            />
          </label>
          {coverErr ? <div className="field__err">{coverErr}</div> : <div className="field__hint">1200×1800, JPG — обрежем по центру в 2:3</div>}
        </div>

        <div className="aed__fields">
          <F label="Название *">
            <input value={w.title} onChange={(e) => set({ title: e.target.value })} maxLength={120} />
          </F>
          <div className="aed__two">
            <F label="Часть / том" hint="&quot;Том первый&quot;, &quot;Часть вторая&quot;">
              <input value={w.part || ""} onChange={(e) => set({ part: e.target.value })} maxLength={60} />
            </F>
            <F label="Серия" hint="Книги одной серии показываются вместе">
              <input value={w.series || ""} onChange={(e) => set({ series: e.target.value })} list="aed-series" maxLength={80} />
              <datalist id="aed-series">
                {series.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </F>
          </div>
          <F label="Подпись под обложкой" hint="&quot;Сборник постапокалиптических рассказов&quot;, &quot;Роман-катастрофа&quot;">
            <input value={w.short} onChange={(e) => set({ short: e.target.value })} maxLength={120} />
          </F>
          <F label="Авторы" hint="Через запятую, сколько угодно. Пусто — не показывать">
            <textarea value={w.authors || ""} onChange={(e) => set({ authors: e.target.value })} rows={2} maxLength={3000} />
          </F>
          <F label="Адрес страницы" hint={`Сайт: /book/${slugify(w.slug) || "…"}/`}>
            <input
              value={w.slug}
              onChange={(e) => {
                setSlugTouched(true);
                set({ slug: e.target.value });
              }}
              maxLength={60}
            />
          </F>
        </div>
      </div>

      <F label="Описание вверху страницы" hint="Абзацы — через пустую строку. Ссылка: [слова](/адрес/), например [в бумажной версии](/shop/имя-книги/)">
        <textarea value={about} onChange={(e) => setAbout(e.target.value)} rows={7} maxLength={6000} />
      </F>
      <F label="Пометка под описанием" hint="Например: &quot;Внимание! Первый рассказ озвучен без опыта…&quot;">
        <input value={w.notice || ""} onChange={(e) => set({ notice: e.target.value })} maxLength={300} />
      </F>
      <F label="Пояснение над списком глав" hint="Отдельной строкой под &quot;Все мои аудиофильмы рекомендуется слушать в наушниках&quot;. Пусто — не показывать">
        <input value={w.listNote || ""} onChange={(e) => set({ listNote: e.target.value || undefined })} maxLength={400} />
      </F>

      <div className="aed__row">
        <fieldset className="aed__set">
          <legend>Версии на сайте</legend>
          {FORMATS.map(([f, l]) => (
            <label key={f} className="check">
              <input
                type="checkbox"
                checked={w.formats.includes(f)}
                onChange={(e) => set({ formats: e.target.checked ? [...w.formats, f] : w.formats.filter((x) => x !== f) })}
              />
              <span>{l}</span>
            </label>
          ))}
          <div className="field__hint">Порядок кнопок на сайте — как отмечено</div>
        </fieldset>
        <fieldset className="aed__set">
          <legend>Части называются</legend>
          <select value={w.unit || "глава"} onChange={(e) => set({ unit: e.target.value })} className="aed__select">
            {UNITS.map(([u, many]) => (
              <option key={u} value={u}>
                {many}
              </option>
            ))}
          </select>
        </fieldset>
        <fieldset className="aed__set">
          <legend>Ещё</legend>
          <label className="check">
            <input type="checkbox" checked={!!w.adult} onChange={(e) => set({ adult: e.target.checked })} />
            <span>18+</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={!!w.paper} onChange={(e) => set({ paper: e.target.checked })} />
            <span>Есть бумажная версия (страница в магазине)</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={!!w.draft} onChange={(e) => set({ draft: e.target.checked })} />
            <span>Черновик — не показывать на сайте</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={!!w.newestFirst} onChange={(e) => set({ newestFirst: e.target.checked || undefined })} />
            <span>Новые части добавлять наверх списка</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={!!w.mixed} onChange={(e) => set({ mixed: e.target.checked || undefined })} />
            <span>Аудио и видео одним списком, кнопка "Аудио | Видео" (как в "Послесловии")</span>
          </label>
        </fieldset>
      </div>
      {w.adult && (
        <F label="Надпись внизу обложки (18+)" hint="&quot;Есть жестокие сцены и нецензурная лексика&quot;">
          <input value={w.warning || ""} onChange={(e) => set({ warning: e.target.value })} maxLength={80} />
        </F>
      )}

      <div className="adm__head aed__chhead">
        <h3 className="cab__sub-h">
          {unit[1]} <span className="adm__count">{chapters.length}</span>
        </h3>
        <button className="btn btn--outline btn--sm" onClick={addCh}>
          + Добавить
        </button>
      </div>
      {chapters.length === 0 && <p className="cab__empty">Пока пусто. Добавленная глава сразу появится в слайдере &quot;Новинки&quot;.</p>}
      <ol className="ach">
        {chapters.map((c, i) => (
          <li key={c.slug} className={`ach__item ${open === c.slug ? "is-open" : ""}`}>
            <div className="ach__row">
              <input className="ach__label" value={c.label} onChange={(e) => setCh(i, { label: e.target.value })} aria-label="Номер" placeholder="Глава 1" maxLength={30} />
              <input className="ach__title" value={c.title} onChange={(e) => setCh(i, { title: e.target.value })} aria-label="Название" placeholder="Название" maxLength={140} />
              <div className="ach__btns">
                <button onClick={() => setOpen(open === c.slug ? null : c.slug)} aria-expanded={open === c.slug}>
                  {open === c.slug ? "Свернуть" : "Доступ и файлы"}
                </button>
                <button onClick={() => moveCh(i, -1)} disabled={i === 0} aria-label="Выше">
                  <IconChevron dir="up" size={16} />
                </button>
                <button onClick={() => moveCh(i, 1)} disabled={i === chapters.length - 1} aria-label="Ниже">
                  <IconChevron dir="down" size={16} />
                </button>
                <button
                  className="is-danger"
                  aria-label="Удалить"
                  onClick={() => confirm(`Удалить "${chName(c) || "без названия"}"?`) && set({ chapters: chapters.filter((_, k) => k !== i) })}
                >
                  <IconClose size={16} />
                </button>
              </div>
            </div>
            <div className="ach__access">
              {w.formats.map((f) => (
                <label key={f} className={`ach__acc ${c.formats.includes(f) ? "" : "is-off"}`}>
                  <input
                    type="checkbox"
                    checked={c.formats.includes(f)}
                    onChange={(e) => setCh(i, { formats: e.target.checked ? [...c.formats, f] : c.formats.filter((x) => x !== f) })}
                  />
                  <span>{FORMATS.find((x) => x[0] === f)?.[1]}</span>
                  {c.formats.includes(f) && (
                    <select
                      value={c.open?.[f] || "user"}
                      onChange={(e) => setCh(i, { open: { ...(c.open || {}), [f]: e.target.value as Level } })}
                      className={`aacc__sel lv-${c.open?.[f] || "user"}`}
                      aria-label={`Доступ: ${FORMATS.find((x) => x[0] === f)?.[1]}`}
                    >
                      {LEVELS.map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  )}
                </label>
              ))}
            </div>
            {open === c.slug && (
              <div className="ach__more">
                <div className="aed__two">
                  <F label="Длительность" hint="1:12:30">
                    <input value={c.duration || ""} onChange={(e) => setCh(i, { duration: e.target.value })} maxLength={12} />
                  </F>
                  <F label="Пометка справа от названия" hint="&quot;Скоро&quot;, &quot;В работе&quot;">
                    <input value={c.tag || ""} onChange={(e) => setCh(i, { tag: e.target.value })} maxLength={80} />
                  </F>
                </div>
                <F label="Пояснение над надписью доступа" hint="Видно всем, в красной рамке. &quot;Спин-офф романа &quot;Дезактивация&quot;&quot;, &quot;Посвящается …&quot;. Каждая строка — отдельно">
                  <textarea value={c.info || ""} onChange={(e) => setCh(i, { info: e.target.value })} rows={2} maxLength={600} />
                </F>
                <F label="Пояснение под надписью доступа" hint="Видно всем. Жанры и прочее: &quot;Антиутопия, мистика, боевик&quot;">
                  <textarea value={c.note || ""} onChange={(e) => setCh(i, { note: e.target.value })} rows={2} maxLength={600} />
                </F>
                <div className="ach__files">
                  {c.formats.includes("audio") && <FileSlot label="Аудио" accept="audio/*" value={c.files?.audio} onPick={(n) => setCh(i, { files: { ...(c.files || {}), audio: n } })} />}
                  {c.formats.includes("video") && <FileSlot label="Видео" accept="video/*" value={c.files?.video} onPick={(n) => setCh(i, { files: { ...(c.files || {}), video: n } })} />}
                </div>
                {c.formats.includes("text") && (
                  <F label="Текст главы" hint="Можно вставить из Word или загрузить .txt. Абзацы — через пустую строку. Пока пусто — в читалке тестовый текст">
                    <textarea value={c.text || ""} onChange={(e) => setCh(i, { text: e.target.value })} rows={6} maxLength={200000} />
                    <label className="btn btn--ghost btn--sm ach__txt">
                      <IconUpload size={16} /> Загрузить .txt
                      <input
                        type="file"
                        accept=".txt,text/plain"
                        hidden
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (f && f.size < 2 * 1024 * 1024) setCh(i, { text: (await f.text()).replace(/\r\n/g, "\n") });
                        }}
                      />
                    </label>
                  </F>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>

      {err && (
        <div className="field__err aed__err" role="alert">
          {err}
        </div>
      )}
      <div className="adm__save aed__save">
        <button className="btn btn--ghost" onClick={onCancel}>
          Отмена
        </button>
        <button className="btn btn--red" onClick={save}>
          {isNew ? "Добавить на сайт" : "Сохранить"}
        </button>
      </div>
    </section>
  );
}

function F({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="field aed__f" role="group" aria-label={label}>
      <span className="field__label">{label}</span>
      {children}
      {hint && <span className="field__hint">{hint}</span>}
    </div>
  );
}

// Аудио и видео в прототипе не храним (тяжёлые) — запоминаем имя файла. На сервере файл загрузится по-настоящему.
function FileSlot({ label, accept, value, onPick }: { label: string; accept: string; value?: string; onPick: (name: string | undefined) => void }) {
  return (
    <div className="fslot">
      <span className="field__label">{label}</span>
      <div className="fslot__row">
        <span className={`fslot__name ${value ? "" : "is-empty"}`}>{value || "файл не выбран"}</span>
        <label className="btn btn--ghost btn--sm">
          <IconUpload size={16} /> {value ? "Заменить" : "Выбрать файл"}
          <input
            type="file"
            accept={accept}
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) onPick(f.name.slice(0, 120));
            }}
          />
        </label>
        {value && (
          <button type="button" className="fslot__x" onClick={() => onPick(undefined)} aria-label="Убрать файл">
            <IconClose size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
