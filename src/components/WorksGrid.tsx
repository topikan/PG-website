"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { Format } from "@/data/works";
import { catalog, useCatalogVersion } from "@/lib/catalog";
import { allFormats } from "@/lib/format";
import WorkCard from "./WorkCard";
import { useAccount } from "./RoleProvider";
import { applyOrder, getOverrides } from "@/lib/overrides";
import { IconClose } from "./Icons";
import { likeCount, myLikes, useLikesVersion } from "@/lib/likes";

/*
  Каталог произведений на главной.
  Фильтры сочетаются между собой: формат + доступ + 18+ + серия, плюс сортировка.
  На ПК — панель над сеткой, на телефоне — кнопка «Фильтры» и шторка снизу.
  Выбранные фильтры попадают в адрес (?format=audio&age=safe...), так что ссылкой можно поделиться.
  Показываем порциями по 12, «Показать ещё» догружает ниже.
  Когда будет сервер, фильтры и порции будут считаться в базе.
*/

type F = {
  format: "all" | Format;
  age: "all" | "adult" | "safe";
  series: string; // "all" или название серии
  sort: "popular" | "default" | "title";
};
// по умолчанию — по популярности (лайкам): чем больше лайков, тем ближе к началу (просьба автора)
const DEFAULT: F = { format: "all", age: "all", series: "all", sort: "popular" };

const OPTIONS = {
  format: [
    ["all", "Все"],
    ["text", "Текст"],
    ["audio", "Аудио"],
    ["video", "Видео"],
    ["image", "Графика"],
  ],
  age: [
    ["all", "Все"],
    ["adult", "Только 18+"],
    ["safe", "Без 18+"],
  ],
  sort: [
    ["popular", "По популярности"],
    ["default", "Сначала новые"],
    ["title", "По названию"],
  ],
} as const;

const GROUP_LABEL = { format: "Формат", age: "Возраст", series: "Серия", sort: "Порядок" };

function readUrl(): F {
  try {
    const q = new URLSearchParams(window.location.search);
    const pick = <K extends keyof typeof OPTIONS>(k: K) => {
      const v = q.get(k);
      return (OPTIONS[k] as readonly (readonly string[])[]).some((o) => o[0] === v) ? v : DEFAULT[k];
    };
    const s = q.get("series");
    return {
      format: pick("format") as F["format"],
      age: pick("age") as F["age"],
      sort: pick("sort") as F["sort"],
      series: s && catalog().some((w) => w.series === s) ? s : "all",
    };
  } catch {
    return DEFAULT;
  }
}

function writeUrl(f: F) {
  try {
    const url = new URL(window.location.href);
    (Object.keys(DEFAULT) as (keyof F)[]).forEach((k) => {
      if (f[k] === DEFAULT[k]) url.searchParams.delete(k);
      else url.searchParams.set(k, f[k]);
    });
    window.history.replaceState(null, "", url);
  } catch {}
}

function Segmented<K extends "format" | "age" | "sort">({
  k,
  value,
  onChange,
}: {
  k: K;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="fgroup" role="radiogroup" aria-label={GROUP_LABEL[k]}>
      <span className="fgroup__label">{GROUP_LABEL[k]}</span>
      <div className="fseg">
        {OPTIONS[k].map(([id, label]) => (
          <button
            key={id}
            role="radio"
            aria-checked={value === id}
            className={value === id ? "is-active" : ""}
            onClick={() => onChange(id)}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function WorksGrid({ title = "Творчество", pageSize = 12 }: { title?: string; pageSize?: number }) {
  const [f, setF] = useState<F>(DEFAULT);
  const [shown, setShown] = useState(pageSize);
  const [sheet, setSheet] = useState(false);

  useEffect(() => setF(readUrl()), []);
  useEffect(() => setShown(pageSize), [f, pageSize]);
  useEffect(() => {
    document.body.style.overflow = sheet ? "hidden" : "";
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSheet(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sheet]);

  const set = (patch: Partial<F>) =>
    setF((prev) => {
      const next = { ...prev, ...patch };
      writeUrl(next);
      return next;
    });
  const reset = () => set(DEFAULT);

  const { adult, ready } = useAccount();
  const ver = useCatalogVersion(ready);
  const likesVer = useLikesVersion();
  const works = catalog();
  const seriesList = Array.from(new Set(works.map((w) => w.series).filter(Boolean))) as string[];
  const list = useMemo(() => {
    // порядок в ленте задаёт автор в админке
    const out = applyOrder(catalog(), ready ? getOverrides().order : undefined).filter(
      (w) =>
        (adult !== "hide" || !w.adult) &&
        (f.format === "all" || allFormats(w).includes(f.format)) &&
        (f.age === "all" || (f.age === "adult" ? !!w.adult : !w.adult)) &&
        (f.series === "all" || w.series === f.series),
    );
    if (f.sort === "popular") {
      // при равных лайках — порядок автора (sort стабильный)
      const mine = myLikes();
      out.sort((a, b) => likeCount(b.slug, mine) - likeCount(a.slug, mine));
    }
    if (f.sort === "title")
      out.sort((a, b) => `${a.title} ${a.part || ""}`.localeCompare(`${b.title} ${b.part || ""}`, "ru"));
    return out;
  }, [f, adult, ready, ver, likesVer]);

  // активные фильтры — чипсами, каждый можно снять крестиком
  const active = (Object.keys(DEFAULT) as (keyof F)[])
    .filter((k) => k !== "sort" && f[k] !== DEFAULT[k])
    .map((k) => {
      const label =
        k === "series"
          ? f.series
          : (OPTIONS[k as "format" | "age"] as readonly (readonly string[])[]).find((o) => o[0] === f[k])?.[1];
      return { k, label: `${GROUP_LABEL[k]}: ${label}` };
    });

  const controls = (
    <>
      <Segmented k="format" value={f.format} onChange={(v) => set({ format: v as F["format"] })} />
      <Segmented k="age" value={f.age} onChange={(v) => set({ age: v as F["age"] })} />
      <label className="fgroup">
        <span className="fgroup__label">{GROUP_LABEL.series}</span>
        <select className="fselect" value={f.series} onChange={(e) => set({ series: e.target.value })}>
          <option value="all">Все серии</option>
          {seriesList.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label className="fgroup">
        <span className="fgroup__label">{GROUP_LABEL.sort}</span>
        <select className="fselect" value={f.sort} onChange={(e) => set({ sort: e.target.value as F["sort"] })}>
          {OPTIONS.sort.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </>
  );

  return (
    <section className="block works" id="works" aria-label={title}>
      <div className="block__head works__head">
        <h2 className="block__title">{title}</h2>
        <button className="btn btn--outline btn--sm ffab" onClick={() => setSheet(true)} aria-haspopup="dialog">
          Фильтры{active.length > 0 && <span className="ffab__count">{active.length}</span>}
        </button>
      </div>

      {/* ПК: панель фильтров */}
      <div className="fbar">{controls}</div>

      {active.length > 0 && (
        <div className="fchips">
          {active.map((a) => (
            <button key={a.k} className="fchip" onClick={() => set({ [a.k]: DEFAULT[a.k] } as Partial<F>)}>
              {a.label} <IconClose size={14} />
            </button>
          ))}
          <button className="fchip fchip--reset" onClick={reset}>
            Сбросить всё
          </button>
        </div>
      )}

      {list.length ? (
        <div className="grid">
          {list.slice(0, shown).map((w) => (
            <WorkCard key={w.slug} work={w} />
          ))}
        </div>
      ) : (
        <div className="empty">
          <p>По таким фильтрам ничего нет.</p>
          <button className="btn btn--outline" onClick={reset}>
            Сбросить фильтры
          </button>
        </div>
      )}

      {list.length > shown && (
        <div className="more">
          <button className="btn btn--outline" onClick={() => setShown((n) => n + pageSize)}>
            Показать ещё ({list.length - shown})
          </button>
        </div>
      )}

      {/* Телефон: шторка снизу */}
      {sheet &&
        createPortal(
        <div className="fsheet" role="dialog" aria-label="Фильтры" onClick={() => setSheet(false)}>
          <div className="fsheet__panel" onClick={(e) => e.stopPropagation()}>
            <div className="fsheet__head">
              <b>Фильтры</b>
              <button className="icon-btn" onClick={() => setSheet(false)} aria-label="Закрыть" autoFocus>
                <IconClose size={22} />
              </button>
            </div>
            <div className="fsheet__body">{controls}</div>
            <div className="fsheet__foot">
              <button className="btn btn--ghost" onClick={reset}>
                Сбросить
              </button>
              <button className="btn btn--red" onClick={() => setSheet(false)}>
                Показать ({list.length})
              </button>
            </div>
          </div>
        </div>,
          document.body, // поверх всего сайта
        )}
    </section>
  );
}
