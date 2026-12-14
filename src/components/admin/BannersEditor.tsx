"use client";

import { useEffect, useState } from "react";
import type { Work } from "@/data/works";
import { allWorks } from "@/lib/catalog";
import { autoSlides, loadBanners, saveBanners, defaultBanners, type Ad, type BannerState, type Slide } from "@/lib/banners";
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

  return (
    <>
      <section className="cab__sec">
        <div className="adm__head">
          <h2 className="cab__h">Новинки — сами</h2>
        </div>
        <p className="cab__hint">
          Добавили книгу или главу в «Произведениях» — она сама появляется в слайдере в шапке с надписью «Новая книга» / «Новая глава» и держится там:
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
              <label key={s.id} className="toggle">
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
            ))}
          </div>
        )}
      </section>

      <section className="cab__sec">
        <div className="adm__head">
          <h2 className="cab__h">Слайды в шапке</h2>
          <button className="btn btn--red btn--sm" onClick={() => setSlideEdit({ id: `s-${Date.now()}`, kicker: "Новая книга", title: "" })}>
            + Добавить слайд
          </button>
        </div>
        <p className="cab__hint">Показываются после новинок. Картинка — 1920×800; всё важное держите ближе к центру.</p>
        <ol className="alist">
          {b.slides.map((s, i) => (
            <li key={s.id} className={s.off ? "is-off" : ""}>
              <span className="alist__img">
                {s.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.image} alt="" />
                ) : (
                  <em>из обложки</em>
                )}
              </span>
              <span className="alist__text">
                <small>{s.kicker}</small>
                <b>{s.title || "без заголовка"}</b>
              </span>
              <span className="alist__btns">
                <button onClick={() => upd({ ...b, slides: b.slides.map((x) => (x.id === s.id ? { ...x, off: !x.off } : x)) })}>{s.off ? "Включить" : "Выключить"}</button>
                <button onClick={() => setSlideEdit(s)}>Изменить</button>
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
          ))}
        </ol>
        {slideEdit && (
          <SlideForm
            s={slideEdit}
            works={works}
            onCancel={() => setSlideEdit(null)}
            onSave={(s) => {
              const exists = b.slides.some((x) => x.id === s.id);
              upd({ ...b, slides: exists ? b.slides.map((x) => (x.id === s.id ? s : x)) : [s, ...b.slides] });
              setSlideEdit(null);
            }}
          />
        )}
      </section>

      <section className="cab__sec">
        <div className="adm__head">
          <h2 className="cab__h">Баннеры на главной</h2>
          <button className="btn btn--red btn--sm" onClick={() => setAdEdit({ id: `a-${Date.now()}`, title: "", text: "", cta: "Подробнее", href: "" })}>
            + Добавить баннер
          </button>
        </div>
        <p className="cab__hint">Стоят под списком произведений: новинки, магазин, второй канал, реклама. Выключенный баннер можно включить в любой момент.</p>
        <ol className="alist">
          {b.ads.map((a, i) => (
            <li key={a.id} className={a.off ? "is-off" : ""}>
              <span className="alist__img">
                {a.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.image} alt="" />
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
                <button onClick={() => setAdEdit(a)}>Изменить</button>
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
          ))}
        </ol>
        {adEdit && (
          <AdForm
            a={adEdit}
            onCancel={() => setAdEdit(null)}
            onSave={(a) => {
              const exists = b.ads.some((x) => x.id === a.id);
              upd({ ...b, ads: exists ? b.ads.map((x) => (x.id === a.id ? a : x)) : [...b.ads, a] });
              setAdEdit(null);
            }}
          />
        )}
        <button className="btn btn--ghost btn--sm" onClick={() => confirm("Вернуть слайды и баннеры как были изначально?") && upd(defaultBanners())}>
          Сбросить баннеры
        </button>
      </section>
    </>
  );
}

function ImagePick({ value, onChange, w, h, label }: { value?: string; onChange: (v?: string) => void; w: number; h: number; label: string }) {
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
                  onChange(await resizeImage(f, w, h));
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

function SlideForm({ s: init, works, onCancel, onSave }: { s: Slide; works: Work[]; onCancel: () => void; onSave: (s: Slide) => void }) {
  const [s, setS] = useState<Slide>(init);
  const [err, setErr] = useState<string | null>(null);
  const linkType = s.slug ? "book" : "url";
  return (
    <form
      className="aform"
      onSubmit={(e) => {
        e.preventDefault();
        if (!s.title.trim()) return setErr("Напишите заголовок");
        if (!s.slug && !(s.href && okHref(s.href.trim()))) return setErr("Ссылка должна начинаться с https:// или /");
        onSave({ ...s, title: s.title.trim(), kicker: s.kicker.trim(), text: s.text?.trim() || undefined, href: s.slug ? undefined : s.href?.trim() });
      }}
    >
      <h3 className="cab__sub-h">{init.title ? "Изменить слайд" : "Новый слайд"}</h3>
      <div className="aed__two">
        <label className="field">
          <span className="field__label">Надпись сверху</span>
          <input value={s.kicker} onChange={(e) => setS({ ...s, kicker: e.target.value })} maxLength={40} placeholder="Новая книга" />
        </label>
        <label className="field">
          <span className="field__label">Заголовок *</span>
          <input value={s.title} onChange={(e) => setS({ ...s, title: e.target.value })} maxLength={60} />
        </label>
      </div>
      <label className="field">
        <span className="field__label">Подзаголовок</span>
        <input value={s.text || ""} onChange={(e) => setS({ ...s, text: e.target.value })} maxLength={90} />
      </label>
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
      <ImagePick label="Картинка 1920×800 (если нет — кадр из обложки книги)" value={s.image} onChange={(image) => setS({ ...s, image })} w={1600} h={667} />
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
        onSave({ ...a, title: a.title.trim(), text: a.text.trim(), cta: a.cta.trim(), href: a.href.trim() });
      }}
    >
      <h3 className="cab__sub-h">{init.title ? "Изменить баннер" : "Новый баннер"}</h3>
      <label className="field">
        <span className="field__label">Заголовок *</span>
        <input value={a.title} onChange={(e) => setA({ ...a, title: e.target.value })} maxLength={60} />
      </label>
      <label className="field">
        <span className="field__label">Текст</span>
        <input value={a.text} onChange={(e) => setA({ ...a, text: e.target.value })} maxLength={160} />
      </label>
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
      <ImagePick label="Картинка (по желанию)" value={a.image} onChange={(image) => setA({ ...a, image })} w={800} h={400} />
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
