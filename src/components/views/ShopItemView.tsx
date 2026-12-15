"use client";

import Link from "next/link";
import { useState } from "react";
import { useAccount } from "@/components/RoleProvider";
import { findWork, useCatalogVersion } from "@/lib/catalog";
import { addOrder, findProduct, kindText, rub, stockText, useShopVersion, type Order, type Product } from "@/lib/shop";
import { ProductPic } from "@/components/shop/Shop";
import { Placeholder } from "@/components/Blocks";
import RichText from "@/components/RichText";

// Страница товара: фото, описание, заявка на заказ (доступна всем, даже гостям)
export default function ShopItemView({ slug }: { slug: string }) {
  const { ready } = useAccount();
  useCatalogVersion(ready);
  useShopVersion();
  const [img, setImg] = useState(0);
  if (!ready)
    return (
      <div className="container page">
        <div className="auth__skeleton" />
      </div>
    );
  // книга с бумажной версией, для которой товар ещё не завели в админке, — всё равно открывается
  const pw = findWork(slug);
  const p: Product | undefined =
    findProduct(slug) ||
    (pw?.paper
      ? { slug: pw.slug, title: `${pw.title}${pw.part ? `. ${pw.part}` : ""}`, kind: "book", price: 0, text: `Бумажное издание. ${pw.short}.`, images: pw.cover ? [pw.cover] : [], work: pw.slug, stock: "preorder" }
      : undefined);
  if (!p || p.off) return <Placeholder title="Товар не найден" stage="404" />;
  const w = p.work ? findWork(p.work) : undefined;
  return (
    <div className="container page">
      <nav className="crumbs" aria-label="Навигация">
        <Link href="/shop/">Магазин</Link>
        <span>/</span>
        <span>{p.title}</span>
      </nav>
      <div className="pitem">
        <div className="pitem__gallery">
          <div className={`pitem__main ${p.kind === "book" ? "is-book" : ""}`}>
            <ProductPic p={p} i={Math.min(img, Math.max(0, p.images.length - 1))} big />
          </div>
          {p.images.length > 1 && (
            <div className="pitem__thumbs">
              {p.images.map((_, i) => (
                <button key={i} className={i === img ? "is-on" : ""} onClick={() => setImg(i)} aria-label={`Фото ${i + 1}`}>
                  <ProductPic p={p} i={i} />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="pitem__info">
          <div className="shopitem__kicker">{kindText[p.kind]}</div>
          <h1 className="book__title">{p.title}</h1>
          <div className="pitem__row">
            <span className="pitem__price">{p.price ? rub(p.price) : "Цена по запросу"}</span>
            <span className={`pcard__stock is-${p.stock} pitem__stock`}>{stockText[p.stock]}</span>
          </div>
          <div className="pitem__text">
            {p.text.split(/\n+/).map((t, i) => (
              <p key={i}>{t}</p>
            ))}
            {w?.about?.[0] && (
              <p className="muted">
                <RichText text={w.about[0]} />
              </p>
            )}
          </div>
          {p.stock === "out" ? (
            <div className="shopitem__box">
              <p>Сейчас этого товара нет. Напишите автору через «Контакты» — он сообщит, когда появится.</p>
            </div>
          ) : (
            <OrderForm p={p} />
          )}
          {w && (
            <Link href={`/book/${w.slug}/`} className="btn btn--ghost">
              ← Слушать и читать на сайте
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

function OrderForm({ p }: { p: Product }) {
  const { account } = useAccount();
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState(1);
  const [name, setName] = useState(account?.name || "");
  const [contact, setContact] = useState(account?.email || account?.tg || "");
  const [address, setAddress] = useState("");
  const [comment, setComment] = useState("");
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  const [done, setDone] = useState<Order | null>(null);

  if (done)
    return (
      <div className="shopitem__box shopitem__box--ok" role="status">
        <div className="shopitem__price">Заявка {done.num} отправлена</div>
        <p>Автор свяжется с вами ({done.contact}), подтвердит наличие и стоимость доставки. Оплачивать сейчас ничего не нужно.</p>
        <Link href="/shop/" className="btn btn--ghost btn--sm">
          Вернуться в магазин
        </Link>
      </div>
    );

  if (!open)
    return (
      <div className="shopitem__box">
        <p>Заказать могут все — даже без регистрации. Заявка придёт автору, он свяжется с вами и договорится об оплате и доставке.</p>
        <button className="btn btn--red btn--lg" onClick={() => setOpen(true)}>
          {p.stock === "preorder" ? "Оформить предзаказ" : "Заказать"}
        </button>
      </div>
    );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (name.trim().length < 2) er.name = "Как к вам обращаться?";
    if (contact.trim().length < 5) er.contact = "Телефон, почта или Telegram — чтобы автор мог связаться";
    if (address.trim().length < 5) er.address = "Город и адрес (или пункт выдачи)";
    if (!agree) er.agree = "Нужно согласие на обработку данных";
    setErr(er);
    if (Object.keys(er).length) return;
    setDone(
      addOrder({
        items: [{ slug: p.slug, title: p.title, price: p.price, qty }],
        name: name.trim(),
        contact: contact.trim(),
        address: address.trim(),
        comment: comment.trim() || undefined,
        userId: account ? `u${account.created}` : undefined,
      }),
    );
  };

  return (
    <form className="shopitem__box oform" onSubmit={submit} noValidate>
      <div className="oform__qty">
        <span>Количество</span>
        <button type="button" onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Меньше">
          −
        </button>
        <b aria-live="polite">{qty}</b>
        <button type="button" onClick={() => setQty(Math.min(20, qty + 1))} aria-label="Больше">
          +
        </button>
        {p.price > 0 && <span className="oform__sum">{rub(p.price * qty)} + доставка</span>}
      </div>
      <label className="field">
        <span className="field__label">Имя *</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />
        {err.name && <span className="field__err">{err.name}</span>}
      </label>
      <label className="field">
        <span className="field__label">Как с вами связаться *</span>
        <input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={120} placeholder="+7…, почта или @telegram" />
        {err.contact && <span className="field__err">{err.contact}</span>}
      </label>
      <label className="field">
        <span className="field__label">Куда доставить *</span>
        <input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} placeholder="Город, адрес или пункт выдачи" autoComplete="street-address" />
        {err.address && <span className="field__err">{err.address}</span>}
      </label>
      <label className="field">
        <span className="field__label">Комментарий</span>
        <textarea className="aform__ta" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} placeholder="Размер, подпись для автографа, удобное время" />
      </label>
      <label className="check">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>
          Согласен(на) на обработку данных по <Link href="/privacy/">политике конфиденциальности</Link>
        </span>
      </label>
      {err.agree && <span className="field__err">{err.agree}</span>}
      <div className="apay__btns">
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setOpen(false)}>
          Отмена
        </button>
        <button className="btn btn--red">Отправить заявку</button>
      </div>
    </form>
  );
}
