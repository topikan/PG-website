"use client";

import { useEffect, useState } from "react";
import type { Work } from "@/data/works";
import { allWorks } from "@/lib/catalog";
import { resizeImage, slugify } from "@/lib/image";
import { coverSrc } from "@/lib/asset";
import {
  defaultProducts,
  kindText,
  loadOrders,
  loadProducts,
  rub,
  saveOrders,
  saveProducts,
  statusText,
  stockText,
  type Order,
  type OrderStatus,
  type Product,
} from "@/lib/shop";
import { IconChevron, IconClose, IconUpload } from "../Icons";

/*
  Магазин в админке:
  - «Заявки» — кто что заказал, контакты, адрес; статус меняется в один клик;
  - «Товары» — бумажные книги и мерч: название, цена, наличие, описание, до 6 фото.
*/
export default function ShopEditor({ onLog }: { onLog: (text: string) => void }) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [edit, setEdit] = useState<Product | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [works, setWorks] = useState<Work[]>([]);
  const [f, setF] = useState<"active" | "all">("active");
  useEffect(() => {
    setProducts(loadProducts());
    setOrders(loadOrders());
    setWorks(allWorks());
  }, []);
  if (!products) return null;

  const saveP = (list: Product[]) => {
    saveProducts(list);
    setProducts(list);
  };
  const saveO = (list: Order[]) => {
    saveOrders(list);
    setOrders(list);
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= products.length) return;
    const n = [...products];
    [n[i], n[j]] = [n[j], n[i]];
    saveP(n);
  };
  const shownOrders = orders.filter((o) => f === "all" || o.status === "new" || o.status === "work" || o.status === "sent");

  return (
    <>
      <section className="cab__sec">
        <div className="adm__head">
          <h2 className="cab__h">Заявки на заказ</h2>
          <div className="adm__filters" role="tablist">
            <button role="tab" aria-selected={f === "active"} className={f === "active" ? "is-on" : ""} onClick={() => setF("active")}>
              Текущие
            </button>
            <button role="tab" aria-selected={f === "all"} className={f === "all" ? "is-on" : ""} onClick={() => setF("all")}>
              Все
            </button>
          </div>
        </div>
        <p className="cab__hint">Заявки с сайта. Свяжитесь с покупателем, договоритесь об оплате и доставке и отмечайте статус. На сервере о новой заявке придёт уведомление в Telegram.</p>
        {shownOrders.length === 0 ? (
          <p className="cab__empty">Заявок пока нет. Оформите тестовую на странице любого товара в магазине.</p>
        ) : (
          <div className="aorders">
            {shownOrders.map((o) => {
              const sum = o.items.reduce((s, i) => s + i.price * i.qty, 0);
              return (
                <article key={o.id} className={`aorder is-${o.status}`}>
                  <div className="aorder__top">
                    <b>{o.num}</b>
                    <span>{new Date(o.created).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                    <span className={`aorder__st is-${o.status}`}>{statusText[o.status]}</span>
                  </div>
                  <ul className="aorder__items">
                    {o.items.map((i, k) => (
                      <li key={k}>
                        {i.title} × {i.qty} {i.price > 0 && <em>{rub(i.price * i.qty)}</em>}
                      </li>
                    ))}
                  </ul>
                  <dl className="aorder__who">
                    <dt>Покупатель</dt>
                    <dd>{o.name}</dd>
                    <dt>Связь</dt>
                    <dd>{o.contact}</dd>
                    <dt>Доставка</dt>
                    <dd>{o.address}</dd>
                    {o.comment && (
                      <>
                        <dt>Комментарий</dt>
                        <dd>{o.comment}</dd>
                      </>
                    )}
                  </dl>
                  <div className="aorder__foot">
                    {sum > 0 && <span className="aorder__sum">Итого {rub(sum)} + доставка</span>}
                    <label className="aorder__sel">
                      Статус
                      <select
                        className="aed__select"
                        value={o.status}
                        onChange={(e) => {
                          const st = e.target.value as OrderStatus;
                          saveO(orders.map((x) => (x.id === o.id ? { ...x, status: st } : x)));
                          onLog(`Заказ ${o.num}: ${statusText[st].toLowerCase()}`);
                        }}
                      >
                        {(Object.keys(statusText) as OrderStatus[]).map((k) => (
                          <option key={k} value={k}>
                            {statusText[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      className="ways__btn is-danger"
                      onClick={() => {
                        if (!confirm(`Удалить заявку ${o.num}? Отменить нельзя.`)) return;
                        saveO(orders.filter((x) => x.id !== o.id));
                        onLog(`Удалил(а) заявку ${o.num}`);
                      }}
                    >
                      Удалить
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="cab__sec">
        <div className="adm__head">
          <h2 className="cab__h">Товары</h2>
          <button
            className="btn btn--red btn--sm"
            onClick={() => {
              setIsNew(true);
              setEdit({ slug: "", title: "", kind: "merch", price: 0, text: "", images: [], stock: "in" });
            }}
          >
            + Добавить товар
          </button>
        </div>
        {edit && (
          <ProductForm
            p={edit}
            isNew={isNew}
            works={works}
            taken={products.map((x) => x.slug)}
            onCancel={() => setEdit(null)}
            onSave={(p) => {
              const exists = products.some((x) => x.slug === p.slug);
              saveP(exists && !isNew ? products.map((x) => (x.slug === p.slug ? p : x)) : [...products, p]);
              onLog(`${isNew ? "Добавил(а)" : "Изменил(а)"} товар «${p.title}»`);
              setEdit(null);
            }}
          />
        )}
        <ol className="alist">
          {products.map((p, i) => (
            <li key={p.slug} className={p.off ? "is-off" : ""}>
              <span className="alist__img">
                {p.images[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.images[0].startsWith("/covers/") ? coverSrc(p.images[0], 600) : p.images[0]} alt="" />
                ) : (
                  <em>нет фото</em>
                )}
              </span>
              <span className="alist__text">
                <b>{p.title}</b>
                <small>
                  {kindText[p.kind]} · {p.price ? rub(p.price) : "цена по запросу"} · {stockText[p.stock]}
                </small>
              </span>
              <span className="alist__btns">
                <button onClick={() => saveP(products.map((x) => (x.slug === p.slug ? { ...x, off: !x.off } : x)))}>{p.off ? "Показать" : "Скрыть"}</button>
                <button
                  onClick={() => {
                    setIsNew(false);
                    setEdit(p);
                  }}
                >
                  Изменить
                </button>
                <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Выше">
                  <IconChevron dir="up" size={16} />
                </button>
                <button onClick={() => move(i, 1)} disabled={i === products.length - 1} aria-label="Ниже">
                  <IconChevron dir="down" size={16} />
                </button>
                <button
                  className="is-danger"
                  aria-label="Удалить"
                  onClick={() => {
                    if (!confirm(`Удалить товар «${p.title}»?`)) return;
                    saveP(products.filter((x) => x.slug !== p.slug));
                    onLog(`Удалил(а) товар «${p.title}»`);
                  }}
                >
                  <IconClose size={16} />
                </button>
              </span>
            </li>
          ))}
        </ol>
        <button className="btn btn--ghost btn--sm" onClick={() => confirm("Вернуть товары как были изначально? Ваши изменения пропадут.") && saveP(defaultProducts())}>
          Сбросить товары
        </button>
      </section>
    </>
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
          // для бумажной книги адрес совпадает с адресом книги — тогда на него ведут ссылки «в бумажной версии»
          slug = p.kind === "book" && p.work && !taken.includes(p.work) ? p.work : slugify(title);
          let k = 2;
          const base = slug;
          while (taken.includes(slug)) slug = `${base}-${k++}`;
        }
        onSave({ ...p, slug, title, text: p.text.trim(), price: Math.max(0, Math.round(p.price)) });
      }}
    >
      <h3 className="cab__sub-h">{isNew ? "Новый товар" : "Изменить товар"}</h3>
      <div className="aed__two">
        <label className="field">
          <span className="field__label">Название *</span>
          <input value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} maxLength={90} />
        </label>
        <label className="field">
          <span className="field__label">Что это</span>
          <select className="aed__select" value={p.kind} onChange={(e) => setP({ ...p, kind: e.target.value as Product["kind"] })}>
            <option value="book">Бумажная книга</option>
            <option value="merch">Мерч</option>
          </select>
        </label>
      </div>
      <div className="aed__two">
        <label className="field">
          <span className="field__label">Цена, ₽ (0 — «по запросу»)</span>
          <input type="number" min={0} max={1000000} value={p.price || ""} onChange={(e) => setP({ ...p, price: Number(e.target.value) || 0 })} />
        </label>
        <label className="field">
          <span className="field__label">Наличие</span>
          <select className="aed__select" value={p.stock} onChange={(e) => setP({ ...p, stock: e.target.value as Product["stock"] })}>
            <option value="in">В наличии</option>
            <option value="preorder">Предзаказ</option>
            <option value="out">Нет в наличии</option>
          </select>
        </label>
      </div>
      {p.kind === "book" && (
        <label className="field">
          <span className="field__label">Какая книга на сайте</span>
          <select
            className="aed__select"
            value={p.work || ""}
            onChange={(e) => {
              const w = works.find((x) => x.slug === e.target.value);
              setP({ ...p, work: w?.slug, images: p.images.length || !w?.cover ? p.images : [w.cover] });
            }}
          >
            <option value="">— не связана —</option>
            {works.map((w) => (
              <option key={w.slug} value={w.slug}>
                {w.title}
                {w.part ? ` (${w.part.toLowerCase()})` : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
        <span className="field__label">Описание</span>
        <textarea className="aform__ta" rows={4} value={p.text} onChange={(e) => setP({ ...p, text: e.target.value })} maxLength={2000} />
      </label>
      <div className="field">
        <span className="field__label">Фото (до 6, первое — на витрине)</span>
        <div className="aphotos">
          {p.images.map((src, i) => (
            <span key={i} className="aphotos__item">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src.startsWith("/covers/") ? coverSrc(src, 600) : src} alt="" />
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
          {p.images.length < 6 && (
            <label className="aphotos__add">
              <IconUpload size={20} />
              <span>Добавить</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                multiple
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []).slice(0, 6 - p.images.length);
                  e.target.value = "";
                  try {
                    setImgErr(null);
                    const out: string[] = [];
                    for (const f of files) out.push(await resizeImage(f, 1000, 1000, false));
                    setP((cur) => ({ ...cur, images: [...cur.images, ...out].slice(0, 6) }));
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
