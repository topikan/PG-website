"use client";

import { Fragment, useEffect, useState } from "react";
import type { Work } from "@/data/works";
import { siteShop } from "@/lib/site";
import { ShopInfoEditor } from "./PagesEditor";
import { allWorks } from "@/lib/catalog";
import { resizeImage, slugify } from "@/lib/image";
import {
  contactLinks,
  defaultProducts,
  goodsSrc,
  loadContacts,
  loadProducts,
  priceText,
  productPrice,
  priceNote,
  saveContacts,
  saveProducts,
  useShopVersion,
  type Product,
  type ShopContacts,
  BUY_OK,
} from "@/lib/shop";
import { IconChevron, IconClose, IconUpload } from "../Icons";

/*
  Магазин в админке:
  - контакты Алисы — куда пишут покупатели после кнопки «Заказать»;
  - товары по подразделам: название, цена, описание, до 10 фото, скрыть/показать, порядок.
*/
export default function ShopEditor({ onLog }: { onLog: (text: string) => void }) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [edit, setEdit] = useState<Product | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [works, setWorks] = useState<Work[]>([]);
  const [cat, setCat] = useState("all");
  useShopVersion();
  useEffect(() => {
    setProducts(loadProducts());
    setWorks(allWorks());
  }, []);
  const { sections, subs } = siteShop();
  if (!products) return null;
  const productCats = products.reduce<Record<string, number>>((m, p) => ((m[p.cat] = (m[p.cat] || 0) + 1), m), {});

  const saveP = (list: Product[]) => {
    saveProducts(list);
    setProducts(list);
  };
  const move = (slug: string, d: -1 | 1) => {
    // двигаем внутри своего подраздела
    const p = products.find((x) => x.slug === slug)!;
    const same = products.filter((x) => x.cat === p.cat);
    const j = same.findIndex((x) => x.slug === slug) + d;
    if (j < 0 || j >= same.length) return;
    const a = products.indexOf(p);
    const b = products.indexOf(same[j]);
    const n = [...products];
    [n[a], n[b]] = [n[b], n[a]];
    saveP(n);
  };
  const shown = products.filter((p) => cat === "all" || p.cat === cat);
  // форма открывается прямо под товаром, который меняем
  const productForm = () =>
    edit && (
          <ProductForm
            key={edit.slug || "new"}
            p={edit}
            isNew={isNew}
            works={works}
            taken={products.map((x) => x.slug)}
            onCancel={() => setEdit(null)}
            onSave={(p) => {
              saveP(isNew ? [...products, p] : products.map((x) => (x.slug === p.slug ? p : x)));
              onLog(`${isNew ? "Добавил(а)" : "Изменил(а)"} товар "${p.title}"`);
              setEdit(null);
            }}
          />
    );

  return (
    <>
      <Contacts onLog={onLog} />
      <ShopInfoEditor productCats={productCats} />

      <section className="cab__sec">
        <div className="adm__head">
          <h2 className="cab__h">Товары</h2>
          <button
            className="btn btn--red btn--sm"
            onClick={() => {
              setIsNew(true);
              setEdit({ slug: "", title: "", cat: cat === "all" || !subs.some((x) => x.id === cat) ? subs[0]?.id || "numbered" : cat, price: 0, text: "", images: [] });
            }}
          >
            + Добавить товар
          </button>
        </div>
        <label className="field ashop__cat">
          <span className="field__label">Подраздел</span>
          <select className="aed__select" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="all">Все товары ({products.length})</option>
            {sections.map((s) => (
              <optgroup key={s.id} label={s.title}>
                {subs
                  .filter((x) => x.section === s.id)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title} ({products.filter((p) => p.cat === x.id).length})
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        {edit && isNew && productForm()}
        {shown.length === 0 ? (
          <p className="cab__empty">В этом подразделе пока нет товаров — на сайте покажется надпись &quot;Скоро появятся&quot;.</p>
        ) : (
          <ol className="alist">
            {shown.map((p) => (
              <Fragment key={p.slug}>
              <li className={`${p.off ? "is-off" : ""} ${!isNew && edit?.slug === p.slug ? "is-editing" : ""}`}>
                <span className="alist__img">
                  {p.images[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={goodsSrc(p.images[0])} alt="" />
                  ) : (
                    <em>нет фото</em>
                  )}
                </span>
                <span className="alist__text">
                  <b>{p.title}</b>
                  <small>
                    {subs.find((x) => x.id === p.cat)?.title || "⚠ подраздел удалён — выберите другой"} · {productPrice(p)} · фото: {p.images.length}
                  </small>
                </span>
                <span className="alist__btns">
                  <button onClick={() => saveP(products.map((x) => (x.slug === p.slug ? { ...x, off: !x.off } : x)))}>{p.off ? "Показать" : "Скрыть"}</button>
                  <button
                    aria-expanded={!isNew && edit?.slug === p.slug}
                    onClick={() => {
                      const same = !isNew && edit?.slug === p.slug;
                      setIsNew(false);
                      setEdit(same ? null : p);
                    }}
                  >
                    {!isNew && edit?.slug === p.slug ? "Свернуть" : "Изменить"}
                  </button>
                  <button onClick={() => move(p.slug, -1)} aria-label="Выше">
                    <IconChevron dir="up" size={16} />
                  </button>
                  <button onClick={() => move(p.slug, 1)} aria-label="Ниже">
                    <IconChevron dir="down" size={16} />
                  </button>
                  <button
                    className="is-danger"
                    aria-label="Удалить"
                    onClick={() => {
                      if (!confirm(`Удалить товар "${p.title}"?`)) return;
                      saveP(products.filter((x) => x.slug !== p.slug));
                      onLog(`Удалил(а) товар "${p.title}"`);
                    }}
                  >
                    <IconClose size={16} />
                  </button>
                </span>
              </li>
              {!isNew && edit?.slug === p.slug && <li className="alist__form">{productForm()}</li>}
              </Fragment>
            ))}
          </ol>
        )}
        <button className="btn btn--ghost btn--sm" onClick={() => confirm("Вернуть товары как были изначально? Ваши изменения пропадут.") && saveP(defaultProducts())}>
          Сбросить товары
        </button>
      </section>
    </>
  );
}

function Contacts({ onLog }: { onLog: (text: string) => void }) {
  const [c, setC] = useState<ShopContacts | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => setC(loadContacts()), []);
  if (!c) return null;
  const l = contactLinks(c, "товар");
  const bad = {
    email: !!c.email && !l.emailText,
    tg: !!c.tg && !l.tgText,
    vk: !!c.vk && !l.vkText,
  };
  return (
    <section className="cab__sec">
      <h2 className="cab__h">Контакты для заказов</h2>
      <p className="cab__hint">Покупатель нажимает &quot;Заказать&quot; и видит эти способы связи. Пустое поле — способ показывается как &quot;появится скоро&quot;.</p>
      <form
        className="aform aform--plain"
        onSubmit={(e) => {
          e.preventDefault();
          if (bad.email || bad.tg || bad.vk) return;
          saveContacts(c);
          onLog("Изменил(а) контакты магазина");
          setSaved(true);
          setTimeout(() => setSaved(false), 2000);
        }}
      >
        <div className="aed__two">
          <label className="field">
            <span className="field__label">Имя представителя</span>
            <input value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} maxLength={40} />
          </label>
          <label className="field">
            <span className="field__label">Почта</span>
            <input type="email" value={c.email} onChange={(e) => setC({ ...c, email: e.target.value })} maxLength={120} placeholder="name@mail.ru" />
            {bad.email && <span className="field__err">Проверьте адрес почты</span>}
          </label>
        </div>
        <div className="aed__two">
          <label className="field">
            <span className="field__label">Telegram</span>
            <input value={c.tg} onChange={(e) => setC({ ...c, tg: e.target.value })} maxLength={64} placeholder="@ник" />
            {bad.tg && <span className="field__err">Ник Telegram: латиница, цифры, _ (от 4 символов)</span>}
          </label>
          <label className="field">
            <span className="field__label">ВКонтакте</span>
            <input value={c.vk} onChange={(e) => setC({ ...c, vk: e.target.value })} maxLength={120} placeholder="vk.com/id123 или короткое имя" />
            {bad.vk && <span className="field__err">Укажите адрес страницы ВК</span>}
          </label>
        </div>
        <div className="apay__btns">
          <button className="btn btn--red btn--sm">{saved ? "Сохранено ✓" : "Сохранить контакты"}</button>
        </div>
      </form>
    </section>
  );
}

function ProductForm({
  p: init,
  isNew,
  works,
  taken,
  onCancel,
  onSave,
}: {
  p: Product;
  isNew: boolean;
  works: Work[];
  taken: string[];
  onCancel: () => void;
  onSave: (p: Product) => void;
}) {
  const { sections, subs } = siteShop();
  const [p, setP] = useState<Product>(init);
  const [err, setErr] = useState<string | null>(null);
  const [imgErr, setImgErr] = useState<string | null>(null);
  return (
    <form
      className="aform"
      onSubmit={(e) => {
        e.preventDefault();
        const title = p.title.trim();
        if (title.length < 2) return setErr("Напишите название");
        let slug = p.slug;
        if (isNew) {
          slug = slugify(title) || "tovar";
          const base = slug;
          let k = 2;
          while (taken.includes(slug)) slug = `${base}-${k++}`;
        }
        onSave({ ...p, slug, title, text: p.text.trim(), price: Math.max(0, Math.round(p.price * 100) / 100), priceLabel: p.priceLabel?.trim() || undefined, priceNote: priceNote(p).trim(), addedAt: p.addedAt || Date.now() });
      }}
    >
      <h3 className="cab__sub-h">{isNew ? "Новый товар" : "Изменить товар"}</h3>
      <div className="aed__two">
        <label className="field">
          <span className="field__label">Название *</span>
          <input value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} maxLength={120} />
        </label>
        <label className="field">
          <span className="field__label">Подраздел</span>
          <select className="aed__select" value={p.cat} onChange={(e) => setP({ ...p, cat: e.target.value })}>
            {!subs.some((x) => x.id === p.cat) && <option value={p.cat}>— выберите подраздел —</option>}
            {sections.map((s) => (
              <optgroup key={s.id} label={s.title}>
                {subs
                  .filter((x) => x.section === s.id)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <div className="aed__two">
        <label className="field">
          <span className="field__label">Цена или надпись (в зелёной рамке)</span>
          <input
            value={p.priceLabel ?? (p.price ? String(p.price) : "")}
            maxLength={120}
            placeholder="25 или: Цену уточняйте у производителя"
            onChange={(e) => {
              const v = e.target.value;
              // число — цена в долларах (как раньше, с пометкой о курсе); слова — показываются как есть
              if (/^\s*\d+([.,]\d{1,2})?\s*$/.test(v)) setP({ ...p, price: Number(v.replace(",", ".")), priceLabel: undefined });
              else setP({ ...p, price: 0, priceLabel: v || undefined });
            }}
          />
          <span className="field__hint">Число — цена в $; любые слова — покажутся вместо цены. Пусто — &quot;Цена уточняется&quot;</span>
        </label>
        <label className="field">
          <span className="field__label">Строка рядом с ценой</span>
          <input value={priceNote(p)} maxLength={200} placeholder="(по курсу на момент оплаты)" onChange={(e) => setP({ ...p, priceNote: e.target.value })} />
          <span className="field__hint">Любой текст, например &quot;(по курсу на момент оплаты)&quot;. Пусто — строки не будет</span>
        </label>
        <label className="field">
          <span className="field__label">Тираж (в красной рамке, например &quot;Тираж №2&quot;)</span>
          <input value={p.edition || ""} onChange={(e) => setP({ ...p, edition: e.target.value || undefined })} maxLength={60} />
        </label>
        <label className="field">
          <span className="field__label">Кнопка на товаре</span>
          <select className="aed__select" value={p.buy !== undefined ? "buy" : "order"} onChange={(e) => setP({ ...p, buy: e.target.value === "buy" ? p.buy || "https://" : undefined })}>
            <option value="order">Связь с Алисой — способы связаться с представителем (контакты ниже)</option>
            <option value="buy">Сторонняя ссылка — товар на другом сайте</option>
          </select>
        </label>
        {p.buy === undefined && (
          <label className="field">
            <span className="field__label">Надпись на кнопке</span>
            <input value={p.orderLabel || ""} onChange={(e) => setP({ ...p, orderLabel: e.target.value || undefined })} maxLength={40} placeholder="Заказать" />
          </label>
        )}
        {p.buy !== undefined && (
          <>
            <label className="field">
              <span className="field__label">Ссылка на товар (https://…)</span>
              <input value={p.buy} onChange={(e) => setP({ ...p, buy: e.target.value })} maxLength={800} placeholder="https://www.ozon.ru/product/…" />
              {p.buy && !BUY_OK.test(p.buy.trim()) && <span className="field__err">Ссылка должна начинаться с https://</span>}
            </label>
            <label className="field">
              <span className="field__label">Надпись на кнопке</span>
              <input value={p.buyLabel || ""} onChange={(e) => setP({ ...p, buyLabel: e.target.value || undefined })} maxLength={40} placeholder="Купить" />
            </label>
          </>
        )}
        <label className="field">
          <span className="field__label">Книга на сайте (кнопка &quot;Слушать и читать&quot;)</span>
          <select className="aed__select" value={p.work || ""} onChange={(e) => setP({ ...p, work: e.target.value || undefined })}>
            <option value="">— нет —</option>
            {works.map((w) => (
              <option key={w.slug} value={w.slug}>
                {w.title}
                {w.part ? ` (${w.part.toLowerCase()})` : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        <span className="field__label">Описание (строки, начинающиеся с &quot;- &quot;, станут списком; ссылки: [слова](https://сайт) или [слова](/book/gorod/))</span>
        <textarea className="aform__ta" rows={5} value={p.text} onChange={(e) => setP({ ...p, text: e.target.value })} maxLength={4000} />
      </label>
      <div className="field">
        <span className="field__label">Фото (до 10, первое — на витрине; стрелкой можно сделать фото первым)</span>
        <div className="aphotos">
          {p.images.map((src, i) => (
            <span key={i} className="aphotos__item">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={goodsSrc(src)} alt="" />
              <span className="aphotos__btns">
                {i > 0 && (
                  <button
                    type="button"
                    aria-label="Сделать первым"
                    onClick={() => {
                      const n = [...p.images];
                      n.splice(i, 1);
                      setP({ ...p, images: [src, ...n] });
                    }}
                  >
                    <IconChevron dir="left" size={14} />
                  </button>
                )}
                <button type="button" aria-label="Убрать фото" onClick={() => setP({ ...p, images: p.images.filter((_, k) => k !== i) })}>
                  <IconClose size={14} />
                </button>
              </span>
            </span>
          ))}
          {p.images.length < 10 && (
            <label className="aphotos__add">
              <IconUpload size={20} />
              <span>Добавить</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                multiple
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []).slice(0, 10 - p.images.length);
                  e.target.value = "";
                  try {
                    setImgErr(null);
                    const out: string[] = [];
                    for (const f of files) out.push(await resizeImage(f, 1400, 1400, false));
                    setP((cur) => ({ ...cur, images: [...cur.images, ...out].slice(0, 10) }));
                  } catch (x) {
                    setImgErr((x as Error).message);
                  }
                }}
              />
            </label>
          )}
        </div>
        {imgErr && <div className="field__err">{imgErr}</div>}
      </div>
      {err && <div className="field__err">{err}</div>}
      <div className="apay__btns">
        <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel}>
          Отмена
        </button>
        <button className="btn btn--red btn--sm">Сохранить товар</button>
      </div>
    </form>
  );
}
