"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { chName, type Chapter, type Format, type Work } from "@/data/works";
import type { Level } from "@/lib/access";
import { allWorks, isCustomCatalog, resetCatalog, saveCatalog } from "@/lib/catalog";
import { resizeImage, slugify } from "@/lib/image";
import { adminPhotoUrls, fileDuration, fmtDuration, logPhotos, MEDIA_KEY, previewUrl, uploadMedia, uploadPhoto, type PhotoItem, type Upload } from "@/lib/media";
import { Cover } from "../WorkCard";
import ConfirmDelete from "./ConfirmDelete";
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
  ["image", "Графика"],
];
const UNITS: [string, string, string][] = [
  // единица, как называется во множественном, метка
  ["глава", "Главы", "Глава"],
  ["эпизод", "Эпизоды", "Эпизод"],
  ["рассказ", "Рассказы", "Рассказ"],
  ["серия", "Серии", "Серия"],
  ["запись", "Записи", "Запись"],
  ["выпуск", "Выпуски", "Выпуск"],
  ["страница", "Страницы", "Страница"],
  ["статья", "Статьи (энциклопедия)", "Статья"],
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

// какие версии можно отметить у главы: у книги «Аудио | Видео» одним списком — и аудио, и видео
const chFormats = (w: Work): Format[] => (w.mixed ? [...new Set<Format>([...w.formats, "audio", w.mixed === "image" ? "image" : "video"])] : w.formats);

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
        others={list.filter((w) => w !== edit).map((w) => ({ slug: w.slug, title: `${w.title}${w.part ? ` (${w.part})` : ""}` }))}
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
              {/* «Удалить» — отдельно, в правом краю, подальше от «В черновик»; подтверждение — окном */}
              <button className="is-danger awork__del" onClick={() => setDel(w.slug)}>
                Удалить
              </button>
              {del === w.slug && (
                <ConfirmDelete
                  what={`"${name(w)}"`}
                  note="Книга пропадёт с сайта вместе со всеми главами. Если нужно просто спрятать её на время — нажмите &quot;В черновик&quot;."
                  onNo={() => setDel(null)}
                  onYes={() => {
                    commit(list.filter((x) => x !== w));
                    setDel(null);
                  }}
                />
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
  others,
  onCancel,
  onSave,
}: {
  work: Work;
  isNew: boolean;
  taken: string[];
  series: string[];
  others: { slug: string; title: string }[];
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
  // правка главы по её адресу — для загрузок, которые заканчиваются позже (берём свежие данные, а не старые)
  const patchCh = (slug: string, fn: (c: Chapter) => Chapter) => setW((x) => ({ ...x, chapters: (x.chapters || []).map((c) => (c.slug === slug ? fn(c) : c)) }));
  const [uploading, setUploading] = useState(0);
  const chapters = w.chapters || [];
  const [delCh, setDelCh] = useState<number | null>(null); // подтверждение удаления главы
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
    // сезон (заголовок группы, как «Сезон 2026» в «Моём Пути») — как у соседней записи; новый сезон — вписать у новой записи
    const season = (w.newestFirst ? chapters[0] : chapters[chapters.length - 1])?.season;
    const c: Chapter = { slug, label, title: "", annotation: "", formats: [...w.formats], access: "free", open, addedAt: Date.now(), ...(season ? { season } : {}) };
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
    if (uploading) return setErr("Дождитесь окончания загрузки файлов");
    const title = w.title.trim();
    if (!title) return setErr("Напишите название");
    const slug = slugify(w.slug);
    if (taken.includes(slug)) return setErr("Такой адрес уже занят другой книгой — поменяйте \"Адрес страницы\"");
    if (!w.formats.length) return setErr("Отметьте хотя бы одну версию: текст, аудио, видео или графика");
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
      statusWhat: w.status === "ongoing" ? w.statusWhat?.trim() || undefined : undefined,
      statusText: w.status ? w.statusText?.trim() || undefined : undefined,
      authors: w.authors?.trim() || undefined,
      short: w.short.trim(),
      about: paragraphs.length ? paragraphs : undefined,
      annotation: undefined,
      notice: w.notice?.trim() || undefined,
      warning: w.adult ? w.warning?.trim() || undefined : undefined,
      chapters: chapters.map((c) => ({
        ...c,
        title: c.title.trim(),
        // версии главы — только из тех, что есть у книги («Аудио | Видео» одним списком: аудио и видео можно всегда)
        formats: c.formats.filter((f) => chFormats(w).includes(f)),
        tag: c.tag?.trim() || undefined,
        note: c.note?.trim() || undefined,
        gtext: c.gtext?.trim() || undefined,
        gtitle: c.formats.length > 1 ? c.gtitle?.trim() || undefined : undefined,
        // в энциклопедии фото — только те, что вставлены в текст статьи
        ...(w.encyclopedia ? { photos: [...new Set([...(c.text || "").matchAll(/\[\[фото (photo\/[a-f0-9]{32}\.jpg)/g)].map((m) => m[1]))] } : {}),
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
            <F label="Серия" hint="Впишите одинаковое название серии у нескольких книг — они покажутся внизу страницы друг у друга">
              <input value={w.series || ""} onChange={(e) => set({ series: e.target.value })} list="aed-series" maxLength={80} />
              <datalist id="aed-series">
                {series.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </F>
          </div>
          <details className="aed__related">
            <summary>Связанные книги {w.related?.length ? `(${w.related.length})` : ""} — показываются внизу страницы в «Другие книги серии»</summary>
            <div className="aed__related-list">
              {others.map((o) => (
                <label key={o.slug}>
                  <input
                    type="checkbox"
                    checked={!!w.related?.includes(o.slug)}
                    onChange={(e) => {
                      const r = new Set(w.related || []);
                      if (e.target.checked) r.add(o.slug);
                      else r.delete(o.slug);
                      set({ related: r.size ? [...r] : undefined });
                    }}
                  />{" "}
                  {o.title}
                </label>
              ))}
            </div>
            <p className="field__hint">Связь работает в обе стороны: отметили здесь — и эта книга появится на странице выбранной.</p>
          </details>
          <F label="Подпись под обложкой" hint="&quot;Сборник постапокалиптических рассказов&quot;, &quot;Роман-катастрофа&quot;">
            <input value={w.short} onChange={(e) => set({ short: e.target.value })} maxLength={300} />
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
        <textarea value={about} onChange={(e) => setAbout(e.target.value)} rows={7} maxLength={30000} />
      </F>
      <F label="Пометка под описанием" hint="Например: &quot;Внимание! Первый рассказ озвучен без опыта…&quot;">
        <textarea value={w.notice || ""} onChange={(e) => set({ notice: e.target.value })} rows={2} maxLength={3000} />
      </F>
      <F label="Пояснение над списком глав" hint="Отдельной строкой под &quot;Все мои аудиофильмы рекомендуется слушать в наушниках&quot;. Пусто — не показывать">
        <textarea value={w.listNote || ""} onChange={(e) => set({ listNote: e.target.value || undefined })} rows={2} maxLength={3000} />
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
          <div className="field__hint">На сайте порядок всегда один: текст, аудио, видео, графика. "Графика" — картинки, к ним можно добавить видео и текст: всё загружается у самой главы и открывается на одном экране</div>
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
          <legend>Статус проекта (плашка на странице книги)</legend>
          <select value={w.status || ""} onChange={(e) => set({ status: (e.target.value || undefined) as Work["status"] })} className="aed__select">
            <option value="">Не показывать</option>
            <option value="done">Зелёная плашка</option>
            <option value="ongoing">Красная плашка</option>
          </select>
          {w.status && (
            <F label="Текст плашки" hint="Пишите что угодно. Пусто — будет «Проект завершён» или «Проект в работе, главы выходят по мере готовности»">
              <textarea rows={2} value={w.statusText || ""} onChange={(e) => set({ statusText: e.target.value })} maxLength={300} placeholder={w.status === "done" ? "Проект завершён" : "Проект в работе. Главы выходят по мере готовности"} />
            </F>
          )}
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
            <input type="checkbox" checked={!!w.encyclopedia} onChange={(e) => set({ encyclopedia: e.target.checked || undefined })} />
            <span>Энциклопедия — статьи по алфавиту, у каждой своя страница с картинками (как ЕСЗ)</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={!!w.newestFirst} onChange={(e) => set({ newestFirst: e.target.checked || undefined })} />
            <span>Новые части добавлять наверх списка</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={w.mixed === true} onChange={(e) => set({ mixed: e.target.checked || undefined })} />
            <span>Аудио и видео одним списком, кнопка "Аудио | Видео" (как в "Послесловии")</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={w.mixed === "image"} onChange={(e) => set({ mixed: e.target.checked ? "image" : undefined })} />
            <span>Аудио и графика одним списком, кнопка "Аудио | Графика"</span>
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
      {w.encyclopedia && chapters.length > 1 && (
        <button
          className="btn btn--ghost btn--sm aed__abc"
          onClick={() => {
            const coll = new Intl.Collator("ru", { numeric: true, sensitivity: "base" });
            set({ chapters: [...chapters].sort((a, b) => coll.compare(a.title, b.title)) });
          }}
        >
          Расставить статьи по алфавиту
        </button>
      )}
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
                  onClick={() => setDelCh(i)}
                >
                  <IconClose size={16} />
                </button>
                {delCh === i && (
                  <ConfirmDelete
                    what={`"${chName(c) || "без названия"}"`}
                    note="Глава пропадёт из книги вместе со своими файлами на сайте. Изменения сохранятся после &quot;Сохранить&quot;."
                    onNo={() => setDelCh(null)}
                    onYes={() => {
                      set({ chapters: chapters.filter((_, k) => k !== i) });
                      setDelCh(null);
                    }}
                  />
                )}
              </div>
            </div>
            <div className="ach__access">
              {chFormats(w).map((f) => (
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
                  <F label="Длительность" hint="Ставится сама при загрузке аудио. Можно поправить: 1:12:30">
                    <input value={c.duration || ""} onChange={(e) => setCh(i, { duration: e.target.value })} maxLength={12} />
                  </F>
                  <F label="Сезон" hint="Заголовок группы в списке, например «Сезон 2027». Новый сезон — впишите у первой записи; следующие новые записи возьмут его сами. Пусто — без заголовка">
                    <input value={c.season || ""} onChange={(e) => setCh(i, { season: e.target.value || undefined })} maxLength={40} placeholder="Сезон 2027" />
                  </F>
                  <F label="Пометка справа от названия" hint="&quot;Скоро&quot;, &quot;В работе&quot; — любой текст">
                    <input value={c.tag || ""} onChange={(e) => setCh(i, { tag: e.target.value })} maxLength={300} />
                  </F>
                </div>
                <label className="aed__check">
                  <input type="checkbox" checked={!!c.soon || !!c.soonIn?.length} onChange={(e) => setCh(i, { soon: e.target.checked || undefined, soonIn: undefined })} /> Ещё не вышла — никому не открывается
                  (надпись доступа — обычная, как у всех платных глав)
                </label>
                <F label="Пояснение над надписью доступа" hint="Видно всем, в красной рамке. &quot;Спин-офф романа &quot;Дезактивация&quot;&quot;, &quot;Посвящается …&quot;. Каждая строка — отдельно">
                  <textarea value={c.info || ""} onChange={(e) => setCh(i, { info: e.target.value })} rows={3} maxLength={5000} />
                </F>
                <F label="Пояснение под надписью доступа" hint="Видно всем. Жанры и прочее: &quot;Антиутопия, мистика, боевик&quot;">
                  <textarea value={c.note || ""} onChange={(e) => setCh(i, { note: e.target.value })} rows={3} maxLength={5000} />
                </F>
                <div className="ach__files">
                  {(["audio", "video"] as const)
                    // к странице "Графики" можно приложить и видео — оно откроется вместе с картинками
                    .filter((f) => c.formats.includes(f) || (f === "video" && c.formats.includes("image")))
                    .map((f) => (
                      <MediaSlot
                        key={f}
                        kind={f}
                        value={c.files?.[f]}
                        onBusy={(d) => setUploading((n) => Math.max(0, n + d))}
                        onDone={(key, dur) =>
                          patchCh(c.slug, (x) => ({
                            ...x,
                            files: { ...(x.files || {}), [f]: key },
                            // длительность ставится сама (по аудио; у видео — если аудио нет)
                            ...(dur && x.formats.includes(f) && (f === "audio" || !x.formats.includes("audio")) ? { duration: fmtDuration(dur) } : {}),
                          }))
                        }
                        onRemove={() => patchCh(c.slug, (x) => ({ ...x, files: { ...(x.files || {}), [f]: undefined } }))}
                      />
                    ))}
                </div>
                {!w.encyclopedia && c.formats.some((f) => f !== "image") && <PhotoSlot
                  label={c.formats.includes("image") ? "Фото к главе (в \"Графике\" не видны)" : "Фото"}
                  value={c.photos || []}
                  onBusy={(d) => setUploading((n) => Math.max(0, n + d))}
                  onChange={(fn) => patchCh(c.slug, (x) => ({ ...x, photos: fn(x.photos || []) }))}
                />}
                {!w.encyclopedia && c.formats.includes("image") && <PhotoSlot
                  label="Картинки графики (страницы комикса)"
                  value={c.gphotos || []}
                  onBusy={(d) => setUploading((n) => Math.max(0, n + d))}
                  onChange={(fn) => patchCh(c.slug, (x) => ({ ...x, gphotos: fn(x.gphotos || []) }))}
                />}
                {!w.encyclopedia && c.formats.includes("image") && c.formats.length > 1 && (
                  <F label="Название в графике" hint="Например, &quot;Страницы 1-10&quot;. Пусто — как у главы">
                    <input value={c.gtitle || ""} onChange={(e) => setCh(i, { gtitle: e.target.value })} maxLength={300} />
                  </F>
                )}
                {c.formats.includes("image") && !w.encyclopedia && (
                  <F label="Текст к графике" hint="Необязательно. Показывается под картинками, доступ — как у &quot;Графики&quot;. С текстом главы не связан. Абзацы — через пустую строку">
                    <textarea value={c.gtext || ""} onChange={(e) => setCh(i, { gtext: e.target.value })} rows={4} maxLength={20000} />
                  </F>
                )}
                {c.formats.includes("text") && (
                  <F
                    label={w.encyclopedia ? "Текст статьи" : "Текст главы"}
                    hint={
                      w.encyclopedia
                        ? "Абзацы — через пустую строку. Картинка: поставьте курсор и нажмите \"Вставить картинку\" — появится строка [[фото … | подпись]], подпись поменяйте на свою. Ссылки: [слова](/book/gorod/) или [слова](https://сайт), на другую статью: выделите слово — появится кнопка \"Ссылка на статью\", выберите статью из списка. Жирный: **слова**. Цветом: ==слова==. Заголовок раздела: отдельная строка, начинается с \"## \". Список: каждая строка начинается с \"- \""
                        : "Можно вставить из Word или загрузить .txt. Абзацы — через пустую строку. Пока пусто — в читалке тестовый текст"
                    }
                  >
                    <textarea
                      id={`chtext-${c.slug}`}
                      value={c.text || ""}
                      onChange={(e) => setCh(i, { text: e.target.value })}
                      rows={w.encyclopedia ? 14 : 6}
                      maxLength={200000}
                    />
                    {w.encyclopedia && (
                      <ArticleLinker
                        taId={`chtext-${c.slug}`}
                        articles={chapters.filter((x) => x.slug !== c.slug && x.title.trim()).map((x) => ({ title: x.title, href: `/book/${w.slug}/a/${x.slug}/` }))}
                        onApply={(from, to, md) => {
                          const t = c.text || "";
                          setCh(i, { text: t.slice(0, from) + md + t.slice(to) });
                        }}
                      />
                    )}
                    {w.encyclopedia && (
                      <div className="aed__hint">
                        Ссылка на эту статью (для гиперссылок): <code>/book/{w.slug}/a/{c.slug}/</code>
                      </div>
                    )}
                    {w.encyclopedia && (
                      <InsertPicture
                        onBusy={(d) => setUploading((n) => Math.max(0, n + d))}
                        onInsert={(key) => {
                          const ta = document.getElementById(`chtext-${c.slug}`) as HTMLTextAreaElement | null;
                          const t = c.text || "";
                          const at = ta ? ta.selectionStart : t.length;
                          const token = `\n\n[[фото ${key} | Подпись к картинке]]\n\n`;
                          patchCh(c.slug, (x) => ({ ...x, text: (t.slice(0, at) + token + t.slice(at)).replace(/\n{3,}/g, "\n\n"), photos: [...(x.photos || []), key] }));
                        }}
                      />
                    )}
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

// «Вставить картинку» в текст статьи: фото уходит в хранилище, в текст встаёт строка [[фото … | подпись]]
/*
  Ссылки на статьи ЭСЗ в два клика: выделяете слово в тексте статьи → над ним кнопка "Ссылка на статью" →
  список статей (с поиском, первым — то, что похоже на выделенное) → нажимаете название → слово становится [слово](/book/…/a/…/).
*/
function ArticleLinker({ taId, articles, onApply }: { taId: string; articles: { title: string; href: string }[]; onApply: (from: number, to: number, md: string) => void }) {
  const [sel, setSel] = useState<{ from: number; to: number; text: string; x: number; y: number } | null>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const openRef = useRef(false);
  openRef.current = open;
  const close = () => {
    setSel(null);
    setOpen(false);
    setQ("");
  };
  useEffect(() => {
    const ta = document.getElementById(taId) as HTMLTextAreaElement | null;
    if (!ta) return;
    const check = (e?: MouseEvent) => {
      const a = ta.selectionStart;
      const b = ta.selectionEnd;
      let text = ta.value.slice(a, b);
      // без пробелов по краям: выделение двойным щелчком часто захватывает пробел
      const lead = text.length - text.trimStart().length;
      text = text.trim();
      if (!text || text.length > 120 || text.includes("\n")) {
        if (!open) setSel(null);
        return;
      }
      const r = ta.getBoundingClientRect();
      const x = e ? e.clientX : r.left + 24;
      const y = e ? e.clientY : r.top + 12;
      setSel({ from: a + lead, to: a + lead + text.length, text, x: Math.min(Math.max(x, 80), window.innerWidth - 80), y: Math.max(y, 50) });
      setOpen(false);
    };
    const onUp = (e: MouseEvent) => setTimeout(() => check(e), 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.shiftKey || e.key.startsWith("Arrow")) setTimeout(() => check(), 0);
    };
    ta.addEventListener("mouseup", onUp);
    ta.addEventListener("keyup", onKey);
    return () => {
      ta.removeEventListener("mouseup", onUp);
      ta.removeEventListener("keyup", onKey);
    };
  }, [taId, open]);
  // закрыть по Esc, при прокрутке и по щелчку мимо
  useEffect(() => {
    if (!sel) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e.type === "mousedown" && box.current?.contains(e.target as Node)) return;
      // щелчок в текст: если список открыт — закрываем (иначе кнопка «Ссылка на статью» остаётся до нового выделения)
      if (e.type === "mousedown" && (e.target as HTMLElement).id === taId && !openRef.current) return;
      // прокрутка самого поля или списка статей — не повод закрывать
      if (e.type === "scroll" && (e.target === document.getElementById(taId) || box.current?.contains(e.target as Node))) return;
      setSel(null);
      setOpen(false);
    };
    window.addEventListener("keydown", close);
    window.addEventListener("mousedown", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("keydown", close);
      window.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [sel, taId]);
  if (!sel) return null;
  const norm = (t: string) => t.toLowerCase().replace(/ё/g, "е");
  const stem = norm(sel.text).slice(0, Math.max(3, Math.min(6, sel.text.length - 2)));
  const term = norm(q.trim());
  const list = articles
    .filter((a) => !term || norm(a.title).includes(term))
    .sort((a, b) => {
      // первыми — похожие на выделенное слово (по началу слова: "Каменки" → "Каменка")
      const sa = norm(a.title).includes(stem) ? 0 : 1;
      const sb = norm(b.title).includes(stem) ? 0 : 1;
      return sa - sb || a.title.localeCompare(b.title, "ru");
    });
  const pick = (href: string) => {
    const md = `[${sel.text.replace(/[[\]]/g, "")}](${href})`;
    // запоминаем прокрутку поля и страницы: после вставки текст не должен «улетать» вниз
    const ta0 = document.getElementById(taId) as HTMLTextAreaElement | null;
    const top = ta0?.scrollTop ?? 0;
    const pageY = window.scrollY;
    onApply(sel.from, sel.to, md);
    setSel(null);
    setOpen(false);
    setQ("");
    setTimeout(() => {
      const ta = document.getElementById(taId) as HTMLTextAreaElement | null;
      ta?.focus({ preventScroll: true });
      ta?.setSelectionRange(sel.from + md.length, sel.from + md.length);
      if (ta) ta.scrollTop = top;
      window.scrollTo({ top: pageY });
    }, 0);
  };
  return (
    <div ref={box} className="alink" style={{ left: sel.x, top: sel.y }}>
      {!open ? (
        <button type="button" className="btn btn--red btn--sm alink__btn" onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(true)}>
          Ссылка на статью
        </button>
      ) : (
        <div className="alink__pop">
          <div className="alink__head">
            <span>&quot;{sel.text}&quot; → ссылка на статью:</span>
            <button type="button" className="alink__x" aria-label="Закрыть" title="Закрыть" onClick={close}>
              ×
            </button>
          </div>
          <input autoFocus placeholder="Поиск по названию" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul className="alink__list">
            {list.length ? (
              list.map((a) => (
                <li key={a.href}>
                  <button type="button" onClick={() => pick(a.href)}>
                    {a.title}
                  </button>
                </li>
              ))
            ) : (
              <li className="alink__none">{articles.length ? "Ничего не нашлось" : "Других статей пока нет"}</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

function InsertPicture({ onInsert, onBusy }: { onInsert: (key: string) => void; onBusy: (d: number) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <>
      <label className={`btn btn--ghost btn--sm ach__txt ${busy ? "is-busy" : ""}`}>
        <IconUpload size={16} /> {busy ? "Загружаю картинку…" : "Вставить картинку"}
        <input
          type="file"
          accept="image/*"
          hidden
          disabled={busy}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setErr("");
            setBusy(true);
            onBusy(1);
            try {
              onInsert(await uploadPhoto(f));
              void logPhotos(1);
            } catch (x) {
              setErr((x as Error).message);
            }
            onBusy(-1);
            setBusy(false);
          }}
        />
      </label>
      {err && <span className="field__err">{err}</span>}
    </>
  );
}

/* Фото к главе / записи (бонус для просмотра): видно тем, кому глава открыта.
   Браузер сам уменьшает фото и кладёт в хранилище; порядок — стрелками, убрать — крестиком.
   Изменения, как и всё остальное, сохраняются кнопкой "Сохранить". */
function PhotoSlot({
  label, value, onChange, onBusy }: {
  label: string; value: string[]; onChange: (fn: (p: string[]) => string[]) => void; onBusy: (d: number) => void }) {
  const [urls, setUrls] = useState<Record<string, PhotoItem>>({});
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [err, setErr] = useState("");
  const need = value.filter((k) => !urls[k]);
  const needKey = need.join(",");
  useEffect(() => {
    if (!needKey) return;
    let live = true;
    adminPhotoUrls(needKey.split(","))
      .then((m) => live && setUrls((u) => ({ ...u, ...m })))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [needKey]);
  const add = async (files: File[]) => {
    if (!files.length) return;
    setErr("");
    setBusy({ done: 0, total: files.length });
    onBusy(1);
    let ok = 0;
    for (const f of files) {
      try {
        const key = await uploadPhoto(f);
        onChange((p) => [...p, key]);
        ok++;
      } catch (e) {
        setErr(`${f.name}: ${(e as Error).message}`);
      }
      setBusy((b) => (b ? { ...b, done: b.done + 1 } : b));
    }
    if (ok) void logPhotos(ok);
    onBusy(-1);
    setBusy(null);
  };
  const move = (i: number, d: number) =>
    onChange((p) => {
      const j = i + d;
      if (j < 0 || j >= p.length) return p;
      const n = [...p];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  return (
    <div className="field aed__f pslot" role="group" aria-label="Фото">
      <span className="field__label">{label} {value.length ? `(${value.length})` : ""}</span>
      {value.length > 0 && (
        <div className="pslot__grid">
          {value.map((k, i) => (
            <div key={k} className="pslot__item">
              {urls[k] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={urls[k].thumb} alt="" />
              ) : (
                <span className="pslot__ph" />
              )}
              <div className="pslot__btns">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Раньше">
                  ←
                </button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label="Позже">
                  →
                </button>
                <button type="button" className="is-danger" onClick={() => onChange((p) => p.filter((x) => x !== k))} aria-label="Убрать фото">
                  <IconClose size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <label className={`btn btn--ghost btn--sm pslot__add ${busy ? "is-busy" : ""}`}>
        <IconUpload size={16} /> {busy ? `Загружаю ${busy.done + 1} из ${busy.total}…` : "Добавить фото"}
        <input
          type="file"
          accept="image/*"
          multiple
          hidden
          disabled={!!busy}
          onChange={(e) => {
            const fs = Array.from(e.target.files || []);
            e.target.value = "";
            void add(fs);
          }}
        />
      </label>
      {err && <span className="field__err">{err}</span>}
      <span className="field__hint">Фото видят те, кому открыта эта глава. Можно выбрать сразу несколько — они уменьшатся сами.</span>
    </div>
  );
}

// Аудио и видео в прототипе не храним (тяжёлые) — запоминаем имя файла. На сервере файл загрузится по-настоящему.
/* Аудио или видео главы: загрузка прямо в хранилище с полосой прогресса.
   Длительность браузер считает сам до загрузки. Сохранить изменения книги — как обычно, кнопкой "Сохранить". */
function MediaSlot({
  kind,
  value,
  onDone,
  onRemove,
  onBusy,
}: {
  kind: "audio" | "video";
  value?: string;
  onDone: (key: string, duration: number | null) => void;
  onRemove: () => void;
  onBusy: (d: number) => void;
}) {
  const [prog, setProg] = useState<{ sent: number; total: number; name: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [just, setJust] = useState(false);
  const [listen, setListen] = useState<string | null>(null);
  const up = useRef<Upload | null>(null);
  const label = kind === "audio" ? "Аудио" : "Видео";
  const uploaded = !!value && MEDIA_KEY.test(value);
  const legacy = !!value && !uploaded; // раньше выбирали файл, но он не загружался
  const mb = (n: number) => (n / 1024 / 1024).toFixed(n < 100 * 1024 * 1024 ? 1 : 0);

  // не уйти со страницы посреди загрузки
  useEffect(() => {
    if (!prog) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [prog]);
  // закрыли редактор — загрузку отменяем
  useEffect(() => () => up.current?.cancel(), []);

  const pick = async (f: File) => {
    setErr(null);
    setJust(false);
    setListen(null);
    const dur = await fileDuration(f);
    if (dur === null && !confirm(`Браузер не смог прочитать файл "${f.name}" как ${kind === "audio" ? "аудио" : "видео"}. Всё равно загрузить?`)) return;
    setProg({ sent: 0, total: f.size, name: f.name });
    onBusy(1);
    const u = uploadMedia(f, kind, (sent, total) => setProg({ sent, total, name: f.name }));
    up.current = u;
    try {
      const r = await u.done;
      onDone(r.key, dur);
      setJust(true);
    } catch (e) {
      const m = (e as Error).message;
      if (m !== "отменено") setErr(`Не загрузилось: ${m}`);
    } finally {
      up.current = null;
      setProg(null);
      onBusy(-1);
    }
  };

  return (
    <div className="fslot">
      <span className="field__label">{label}</span>
      {prog ? (
        <div className="fslot__up">
          <div className="fslot__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((prog.sent / prog.total) * 100)}>
            <span style={{ width: `${(prog.sent / prog.total) * 100}%` }} />
          </div>
          <div className="fslot__row">
            <span className="fslot__name">
              {prog.name}: {Math.floor((prog.sent / prog.total) * 100)}% ({mb(prog.sent)} из {mb(prog.total)} МБ)
            </span>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => up.current?.cancel()}>
              Отменить
            </button>
          </div>
          <span className="field__hint">Не закрывайте страницу, пока идёт загрузка.</span>
        </div>
      ) : (
        <div className="fslot__row">
          <span className={`fslot__name ${uploaded ? "is-ok" : "is-empty"}`}>
            {uploaded ? (just ? "Загружено ✓ — нажмите \"Сохранить\" внизу" : "Загружено ✓") : legacy ? `"${value}" — файл не загружен, выберите его ещё раз` : "файл не загружен"}
          </span>
          {uploaded && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={async () => {
                try {
                  setListen(await previewUrl(value!));
                } catch (e) {
                  setErr((e as Error).message);
                }
              }}
            >
              {kind === "audio" ? "Прослушать" : "Посмотреть"}
            </button>
          )}
          <label className="btn btn--ghost btn--sm">
            <IconUpload size={16} /> {uploaded ? "Заменить" : "Загрузить файл"}
            <input
              type="file"
              accept={kind === "audio" ? "audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac" : "video/*,.mp4,.webm,.mov,.m4v"}
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) pick(f);
              }}
            />
          </label>
          {value && (
            <button type="button" className="fslot__x" onClick={() => (setListen(null), onRemove())} aria-label="Убрать файл">
              <IconClose size={16} />
            </button>
          )}
        </div>
      )}
      {listen &&
        (kind === "audio" ? (
          <audio className="fslot__play" src={listen} controls autoPlay preload="metadata" />
        ) : (
          <video className="fslot__play" src={listen} controls autoPlay playsInline preload="metadata" />
        ))}
      {err && <span className="field__err">{err}</span>}
    </div>
  );
}
