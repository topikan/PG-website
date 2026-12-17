"use client";

import { Fragment, useEffect, useState } from "react";
import type { Work } from "@/data/works";
import { allWorks } from "@/lib/catalog";
import { autoSlides, loadBanners, saveBanners, defaultBanners, slidePos, posStyle, POS0, type Ad, type BannerState, type Pos, type Slide } from "@/lib/banners";
import { coverSrc } from "@/lib/asset";
import Framer from "./Framer";
import { resizeImage } from "@/lib/image";
import { IconChevron, IconClose, IconUpload } from "../Icons";

/*
  Баннеры в админке:
  - «Новинки» — появляются сами, когда в «Произведениях» добавили книгу или главу; держатся N дней;
  - свои слайды в шапке — текст, ссылка на книгу или куда угодно, своя картинка;
  - баннеры на главной — заголовок, текст, кнопка, ссылка, картинка.
*/

const okHref = (h: string) => /^https?:\/\//.test(h) || h.startsWith("/");

export default function BannersEditor() {
  const [b, setB] = useState<BannerState | null>(null);
  const [works, setWorks] = useState<Work[]>([]);
  const [slideEdit, setSlideEdit] = useState<Slide | null>(null);
  const [adEdit, setAdEdit] = useState<Ad | null>(null);
  const [frameSlug, setFrameSlug] = useState<string | null>(null);
  useEffect(() => {
    setB(loadBanners());
    setWorks(allWorks());
  }, []);
  if (!b) return null;
  const upd = (next: BannerState) => {
    saveBanners(next);
    setB(next);
  };
  const auto = autoSlides(works, b);
  const move = <T,>(arr: T[], i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= arr.length) return arr;
    const n = [...arr];
    [n[i], n[j]] = [n[j], n[i]];
    return n;
  };

  // форма редактирования открывается прямо под выбранным элементом — не нужно её искать на странице
  const slideForm = () =>
    slideEdit && (
          <SlideForm
            key={slideEdit.id}
            s={slideEdit}
            works={works}
            b={b}
            onCancel={() => setSlideEdit(null)}
            onSave={(s, cover) => {
              const exists = b.slides.some((x) => x.id === s.id);
              upd({
                ...b,
                slides: exists ? b.slides.map((x) => (x.id === s.id ? s : x)) : [s, ...b.slides],
                coverPos: cover && s.slug ? { ...b.coverPos, [s.slug]: cover } : b.coverPos,
              });
              setSlideEdit(null);
            }}
          />
    );
  const adForm = () =>
    adEdit && (
          <AdForm
            key={adEdit.id}
            a={adEdit}
            onCancel={() => setAdEdit(null)}
            onSave={(a) => {
              const exists = b.ads.some((x) => x.id === a.id);
              upd({ ...b, ads: exists ? b.ads.map((x) => (x.id === a.id ? a : x)) : [...b.ads, a] });
              setAdEdit(null);
            }}
          />
    );
  const isNewSlide = !!slideEdit && !b.slides.some((x) => x.id === slideEdit.id);
  const isNewAd = !!adEdit && !b.ads.some((x) => x.id === adEdit.id);

  return (
    <>
      <section className="cab__sec">
        <div className="adm__head">
          <h2 className="cab__h">Новинки — сами</h2>
        </div>
        <p className="cab__hint">
          Добавили книгу или главу в &quot;Произведениях&quot; — она сама появляется в слайдере в шапке с надписью &quot;Новая книга&quot; / &quot;Новая глава&quot; и держится там:
        </p>
        <label className="aed__days">
          <input
            type="number"
            min={1}
            max={365}
            value={b.autoDays}
            onChange={(e) => upd({ ...b, autoDays: Math.min(365, Math.max(1, Number(e.target.value) || 30)) })}
          />
          дней
        </label>
        {auto.length === 0 ? (
          <p className="cab__empty">Сейчас новинок нет.</p>
        ) : (
          <div className="abans">
            {auto.map((s) => (
              <div key={s.id} className="aauto">
              <label className="toggle">
                <input
                  type="checkbox"
                  role="switch"
                  checked={!b.autoOff.includes(s.id)}
                  onChange={(e) => upd({ ...b, autoOff: e.target.checked ? b.autoOff.filter((x) => x !== s.id) : [...b.autoOff, s.id] })}
                />
                <span className="toggle__ui" aria-hidden />
                <span className="toggle__text">
                  {s.kicker}: {s.title}
                  {s.text && <small>{s.text}</small>}
                </span>
              </label>
              <button type="button" className="ways__btn" onClick={() => setFrameSlug(frameSlug === s.slug ? null : s.slug!)} aria-expanded={frameSlug === s.slug}>
                {frameSlug === s.slug ? "Свернуть" : "Кадр"}
              </button>
              {frameSlug === s.slug && (
                <div className="aauto__form">
                  <CoverFrames key={s.slug} b={b} works={works} open={frameSlug} setOpen={setFrameSlug} onSave={(slug, p) => upd({ ...b, coverPos: { ...b.coverPos, [slug]: p } })} />
                </div>
              )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="cab__sec">
        <div className="adm__head">
          <h2 className="cab__h">Слайды в шапке</h2>
          <button className="btn btn--red btn--sm" onClick={() => setSlideEdit({ id: `s-${Date.now()}`, kicker: "", title: "" })}>
            + Добавить слайд
          </button>
        </div>
        <p className="cab__hint">Баннер — это просто картинка 1920×800, которая ведёт на книгу (или по своей ссылке). Надписи рисуйте прямо на картинке. Показываются после новинок.</p>
        {isNewSlide && slideForm()}
        <ol className="alist">
          {b.slides.map((s, i) => (
            <Fragment key={s.id}>
            <li className={`${s.off ? "is-off" : ""} ${slideEdit?.id === s.id ? "is-editing" : ""}`}>
              <span className="alist__img alist__img--wide">
                {(() => {
                  const w = works.find((x) => x.slug === s.slug);
                  const src = s.image || (w?.cover ? coverSrc(w.cover, 600) : "");
                  return src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={src} alt="" style={posStyle(slidePos(s, w, b))} />
                  ) : (
                    <em>нет картинки</em>
                  );
                })()}
              </span>
              <span className="alist__text">
                <b>{s.title || works.find((w) => w.slug === s.slug)?.title || "без подписи"}</b>
                <small>{s.slug ? `→ книга: ${works.find((w) => w.slug === s.slug)?.title || s.slug}` : s.href}</small>
              </span>
              <span className="alist__btns">
                <button onClick={() => upd({ ...b, slides: b.slides.map((x) => (x.id === s.id ? { ...x, off: !x.off } : x)) })}>{s.off ? "Включить" : "Выключить"}</button>
                <button onClick={() => setSlideEdit(slideEdit?.id === s.id ? null : s)} aria-expanded={slideEdit?.id === s.id}>
                  {slideEdit?.id === s.id ? "Свернуть" : "Изменить"}
                </button>
                <button onClick={() => upd({ ...b, slides: move(b.slides, i, -1) })} disabled={i === 0} aria-label="Выше">
                  <IconChevron dir="up" size={16} />
                </button>
                <button onClick={() => upd({ ...b, slides: move(b.slides, i, 1) })} disabled={i === b.slides.length - 1} aria-label="Ниже">
                  <IconChevron dir="down" size={16} />
                </button>
                <button className="is-danger" aria-label="Удалить" onClick={() => confirm("Удалить слайд?") && upd({ ...b, slides: b.slides.filter((x) => x.id !== s.id) })}>
                  <IconClose size={16} />
                </button>
              </span>
            </li>
            {slideEdit?.id === s.id && <li className="alist__form">{slideForm()}</li>}
            </Fragment>
          ))}
        </ol>
      </section>

      <section className="cab__sec">
        <div className="adm__head">
          <h2 className="cab__h">Баннеры на главной</h2>
          <button className="btn btn--red btn--sm" onClick={() => setAdEdit({ id: `a-${Date.now()}`, title: "", text: "", cta: "Подробнее", href: "" })}>
            + Добавить баннер
          </button>
        </div>
        <p className="cab__hint">Стоят под списком произведений: новинки, магазин, второй канал, реклама. Выключенный баннер можно включить в любой момент.</p>
        {isNewAd && adForm()}
        <ol className="alist">
          {b.ads.map((a, i) => (
            <Fragment key={a.id}>
            <li className={`${a.off ? "is-off" : ""} ${adEdit?.id === a.id ? "is-editing" : ""}`}>
              <span className="alist__img">
                {a.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.image} alt="" style={posStyle(a.pos)} />
                ) : (
                  <em>без картинки</em>
                )}
              </span>
              <span className="alist__text">
                <b>{a.title || "без заголовка"}</b>
                <small>{a.text}</small>
              </span>
              <span className="alist__btns">
                <button onClick={() => upd({ ...b, ads: b.ads.map((x) => (x.id === a.id ? { ...x, off: !x.off } : x)) })}>{a.off ? "Включить" : "Выключить"}</button>
                <button onClick={() => setAdEdit(adEdit?.id === a.id ? null : a)} aria-expanded={adEdit?.id === a.id}>
                  {adEdit?.id === a.id ? "Свернуть" : "Изменить"}
                </button>
                <button onClick={() => upd({ ...b, ads: move(b.ads, i, -1) })} disabled={i === 0} aria-label="Выше">
                  <IconChevron dir="up" size={16} />
                </button>
                <button onClick={() => upd({ ...b, ads: move(b.ads, i, 1) })} disabled={i === b.ads.length - 1} aria-label="Ниже">
                  <IconChevron dir="down" size={16} />
                </button>
                <button className="is-danger" aria-label="Удалить" onClick={() => confirm("Удалить баннер?") && upd({ ...b, ads: b.ads.filter((x) => x.id !== a.id) })}>
                  <IconClose size={16} />
                </button>
              </span>
            </li>
            {adEdit?.id === a.id && <li className="alist__form">{adForm()}</li>}
            </Fragment>
          ))}
        </ol>
        <button className="btn btn--ghost btn--sm" onClick={() => confirm("Вернуть слайды и баннеры как были изначально?") && upd(defaultBanners())}>
          Сбросить баннеры
        </button>
      </section>
    </>
  );
}

function ImagePick({ value, onChange, w, h, label, crop = true }: { value?: string; onChange: (v?: string) => void; w: number; h: number; label: string; crop?: boolean }) {
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="field">
      <span className="field__label">{label}</span>
      <div className="aimg">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" />
        ) : (
          <span className="aimg__ph">нет</span>
        )}
        <div className="aimg__btns">
          <label className="btn btn--ghost btn--sm">
            <IconUpload size={16} /> {value ? "Заменить" : "Загрузить"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  setErr(null);
                  onChange(await resizeImage(f, w, h, crop));
                } catch (x) {
                  setErr((x as Error).message);
                }
              }}
            />
          </label>
          {value && (
            <button type="button" className="ways__btn" onClick={() => onChange(undefined)}>
              Убрать
            </button>
          )}
        </div>
      </div>
      {err && <div className="field__err">{err}</div>}
    </div>
  );
}

function coverDefault(w?: Work): Pos {
  return slidePos({ id: "", kicker: "", title: "" }, w, { ...defaultBanners() });
}

function CoverFrames({ b, works, open, setOpen, onSave }: { b: BannerState; works: Work[]; open: string | null; setOpen: (s: string | null) => void; onSave: (slug: string, p: Pos) => void }) {
  const w = works.find((x) => x.slug === open);
  const [p, setP] = useState<Pos | null>(null);
  useEffect(() => setP(null), [open]);
  if (!w || !w.cover) return null;
  const cur = p || slidePos({ id: "", kicker: "", title: "", slug: w.slug }, w, b);
  return (
    <div className="aform">
      <h3 className="cab__sub-h">Кадр обложки &quot;{w.title}{w.part ? `. ${w.part}` : ""}&quot; в баннере</h3>
      <Framer src={coverSrc(w.cover, 1200)} value={cur} onChange={setP} aspect="1920 / 800" def={coverDefault(w)} />
      <div className="apay__btns">
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setOpen(null)}>
          Отмена
        </button>
        <button
          type="button"
          className="btn btn--red btn--sm"
          onClick={() => {
            onSave(w.slug, cur);
            setOpen(null);
          }}
        >
          Сохранить кадр
        </button>
      </div>
    </div>
  );
}

function SlideForm({ s: init, works, b, onCancel, onSave }: { s: Slide; works: Work[]; b: BannerState; onCancel: () => void; onSave: (s: Slide, cover?: Pos) => void }) {
  const [s, setS] = useState<Slide>(init);
  const [cover, setCover] = useState<Pos | undefined>(undefined);
  const work = works.find((w) => w.slug === s.slug);
  const [err, setErr] = useState<string | null>(null);
  const linkType = s.slug ? "book" : "url";
  return (
    <form
      className="aform"
      onSubmit={(e) => {
        e.preventDefault();
        if (!s.image && !s.slug) return setErr("Загрузите картинку или выберите книгу — тогда возьмём кадр из обложки");
        if (!s.slug && !(s.href && okHref(s.href.trim()))) return setErr("Ссылка должна начинаться с https:// или /");
        onSave({ ...s, title: s.title.trim(), kicker: s.kicker.trim(), text: s.text?.trim() || undefined, href: s.slug ? undefined : s.href?.trim(), pos: s.image ? s.pos : undefined }, s.image ? undefined : cover);
      }}
    >
      <h3 className="cab__sub-h">{init.title ? "Изменить слайд" : "Новый слайд"}</h3>
      <ImagePick label="Своя картинка 1920×800 (без неё — кадр из обложки книги)" value={s.image} onChange={(image) => setS({ ...s, image, pos: undefined })} w={1920} h={1440} crop={false} />
      <div className="aed__two">
        <label className="field">
          <span className="field__label">Куда ведёт</span>
          <select
            className="aed__select"
            value={linkType === "book" ? s.slug : "__url"}
            onChange={(e) => (e.target.value === "__url" ? setS({ ...s, slug: undefined, href: s.href || "" }) : setS({ ...s, slug: e.target.value, href: undefined }))}
          >
            <option value="__url">Своя ссылка</option>
            {works.map((w) => (
              <option key={w.slug} value={w.slug}>
                {w.title}
                {w.part ? ` (${w.part.toLowerCase()})` : ""}
              </option>
            ))}
          </select>
        </label>
        {linkType === "url" && (
          <label className="field">
            <span className="field__label">Ссылка</span>
            <input value={s.href || ""} onChange={(e) => setS({ ...s, href: e.target.value })} placeholder="https://… или /shop/" maxLength={300} />
          </label>
        )}
      </div>
      {s.image ? (
        <Framer src={s.image} value={s.pos || POS0} onChange={(pos) => setS({ ...s, pos })} aspect="1920 / 800" />
      ) : work?.cover ? (
        <Framer
          src={coverSrc(work.cover, 1200)}
          value={cover || slidePos({ ...s, image: undefined }, work, b)}
          onChange={setCover}
          aspect="1920 / 800"
          def={coverDefault(work)}
          label="Кадр обложки в баннере (общий для этой книги)"
        />
      ) : null}
      <label className="field">
        <span className="field__label">Подпись для поиска и незрячих (на картинке не видна)</span>
        <input value={s.title} onChange={(e) => setS({ ...s, title: e.target.value })} maxLength={90} placeholder="Новая книга: Дезактивация" />
      </label>
      {err && <div className="field__err">{err}</div>}
      <div className="apay__btns">
        <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel}>
          Отмена
        </button>
        <button className="btn btn--red btn--sm">Сохранить слайд</button>
      </div>
    </form>
  );
}

function AdForm({ a: init, onCancel, onSave }: { a: Ad; onCancel: () => void; onSave: (a: Ad) => void }) {
  const [a, setA] = useState<Ad>(init);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      className="aform"
      onSubmit={(e) => {
        e.preventDefault();
        if (!a.title.trim()) return setErr("Напишите заголовок");
        if (a.cta.trim() && !okHref(a.href.trim())) return setErr("Ссылка должна начинаться с https:// или /");
        onSave({ ...a, title: a.title.trim(), kicker: a.kicker?.trim() || undefined, text: a.text.trim(), cta: a.cta.trim(), href: a.href.trim() });
      }}
    >
      <h3 className="cab__sub-h">{init.title ? "Изменить баннер" : "Новый баннер"}</h3>
      <label className="field">
        <span className="field__label">Заголовок *</span>
        <input value={a.title} onChange={(e) => setA({ ...a, title: e.target.value })} maxLength={60} />
      </label>
      <label className="field">
        <span className="field__label">Надпись над заголовком (по желанию)</span>
        <input value={a.kicker || ""} onChange={(e) => setA({ ...a, kicker: e.target.value })} maxLength={40} placeholder="Второй канал автора" />
      </label>
      <label className="field">
        <span className="field__label">Текст (каждая строка — с новой строки)</span>
        <textarea value={a.text} onChange={(e) => setA({ ...a, text: e.target.value })} maxLength={300} rows={3} />
      </label>
      <ImagePick label="Аватарка слева (круглая)" value={a.avatar?.startsWith("data:") ? a.avatar : undefined} onChange={(avatar) => setA({ ...a, avatar })} w={256} h={256} crop />
      <div className="aed__two">
        <label className="field">
          <span className="field__label">Надпись на кнопке</span>
          <input value={a.cta} onChange={(e) => setA({ ...a, cta: e.target.value })} maxLength={30} placeholder="Смотреть" />
        </label>
        <label className="field">
          <span className="field__label">Ссылка кнопки</span>
          <input value={a.href} onChange={(e) => setA({ ...a, href: e.target.value })} placeholder="https://… или /shop/" maxLength={300} />
        </label>
      </div>
      <ImagePick label="Картинка (по желанию)" value={a.image} onChange={(image) => setA({ ...a, image, pos: undefined })} w={1200} h={1200} crop={false} />
      {a.image && <Framer src={a.image} value={a.pos || POS0} onChange={(pos) => setA({ ...a, pos })} aspect="5 / 2" label="Кадр картинки (справа в баннере)" />}
      {err && <div className="field__err">{err}</div>}
      <div className="apay__btns">
        <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel}>
          Отмена
        </button>
        <button className="btn btn--red btn--sm">Сохранить баннер</button>
      </div>
    </form>
  );
}
