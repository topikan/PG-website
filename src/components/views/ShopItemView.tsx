"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAccount } from "@/components/RoleProvider";
import { findWork, useCatalogVersion } from "@/lib/catalog";
import { contactLinks, findProduct, goodsSrc, hasNumPrice, loadContacts, PRICE_NOTE, productPrice, useShopVersion, type Product } from "@/lib/shop";
import { markProductSeen } from "@/lib/updates";
import AuthorText from "@/components/AuthorText";
import { siteShop } from "@/lib/site";
import { ProductPic } from "@/components/shop/Shop";
import { Placeholder } from "@/components/Blocks";
import Modal from "@/components/Modal";
import { IconChevron, IconTelegram, IconVK, IconZoom } from "@/components/Icons";
import Lightbox from "@/components/shop/Lightbox";

// Страница товара: фото, описание, цена и кнопка «Заказать» → способы связи с Алисой
export default function ShopItemView({ slug }: { slug: string }) {
  const { ready } = useAccount();
  useCatalogVersion(ready);
  useShopVersion();
  const [img, setImg] = useState(0);
  const [order, setOrder] = useState(false);
  const [view, setView] = useState<number | null>(null);
  const close = useCallback(() => setOrder(false), []);
  // открыл товар — красная точка «новое» на нём (и выше по разделам) пропадает
  useEffect(() => {
    if (ready) markProductSeen(slug);
  }, [ready, slug]);
  if (!ready)
    return (
      <div className="container page">
        <div className="auth__skeleton" />
      </div>
    );
  // книга с бумажной версией, для которой товар ещё не заведён, — всё равно открывается
  const pw = findWork(slug);
  const p: Product | undefined =
    findProduct(slug) ||
    (pw?.paper
      ? { slug: pw.slug, title: `${pw.title}${pw.part ? ` (${pw.part.toLowerCase()})` : ""}`, cat: "", price: 0, text: "Подробное описание товара скоро появится.", images: pw.cover ? [pw.cover] : [], work: pw.slug }
      : undefined);
  if (!p || p.off) return <Placeholder title="Товар не найден" stage="404" />;
  const w = p.work ? findWork(p.work) : undefined;
  const shop = siteShop();
  const sub = shop.subs.find((x) => x.id === p.cat);
  const sec = sub && shop.sections.find((x) => x.id === sub.section);
  const n = p.images.length;
  const cur = Math.min(img, Math.max(0, n - 1));
  return (
    <div className="container page">
      <nav className="crumbs" aria-label="Навигация">
        <Link href="/shop/">Магазин</Link>
        {sub && sec && (
          <>
            <span>/</span>
            <Link href={`/shop/#${sub.id}`}>{sub.title}</Link>
          </>
        )}
        <span>/</span>
        <span>{p.title}</span>
      </nav>
      <div className="pitem">
        <div className="pitem__gallery">
          <div className="pitem__main">
            {n > 0 ? (
              <button className="pitem__open" onClick={() => setView(cur)} aria-label="Открыть фото на весь экран">
                <ProductPic p={p} i={cur} big />
                <span className="pitem__zoom" aria-hidden>
                  <IconZoom size={18} /> Открыть фото
                </span>
              </button>
            ) : (
              <ProductPic p={p} i={cur} big />
            )}
            {n > 1 && (
              <>
                <button className="pitem__nav is-prev" aria-label="Предыдущее фото" onClick={() => setImg((cur - 1 + n) % n)}>
                  <IconChevron dir="left" size={22} />
                </button>
                <button className="pitem__nav is-next" aria-label="Следующее фото" onClick={() => setImg((cur + 1) % n)}>
                  <IconChevron dir="right" size={22} />
                </button>
                <span className="pitem__count">
                  {cur + 1} / {n}
                </span>
              </>
            )}
          </div>
          {n > 1 && (
            <div className="pitem__thumbs">
              {p.images.map((_, i) => (
                <button key={i} className={i === cur ? "is-on" : ""} onClick={() => setImg(i)} aria-label={`Фото ${i + 1}`}>
                  <ProductPic p={p} i={i} />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="pitem__info">
          {sub && <div className="shopitem__kicker">{sub.title}</div>}
          <h1 className="book__title">{p.title}</h1>
          <div className="pitem__row">
            <span className="pitem__price pprice">{productPrice(p)}</span>
            {hasNumPrice(p) && <span className="pitem__note">{PRICE_NOTE}</span>}
          </div>
          {p.edition && <div className="pitem__edition">{p.edition}</div>}
          <ProductText text={p.text} />
          {p.buy ? (
            <div className="shopitem__box">
              <a className="btn btn--red btn--lg" href={p.buy} target="_blank" rel="noopener noreferrer nofollow">
                {p.buyLabel || "Купить"} ↗
              </a>
            </div>
          ) : (
            <div className="shopitem__box">
              <button className="btn btn--red btn--lg" onClick={() => setOrder(true)}>
                {p.orderLabel || "Заказать"}
              </button>
            </div>
          )}
          {w && (
            <Link href={`/book/${w.slug}/`} className="btn btn--ghost">
              Слушать и читать на сайте
            </Link>
          )}
        </div>
        {/* описание раздела: на ПК — под фото (без пустоты слева), на телефоне — после описания товара */}
        {sub && sub.text.length > 0 && (
          <section className="pitem__about">
            <h2 className="shop__h3">{sub.title}</h2>
            {sub.text.map((t, i) => (
              <p key={i}>{t}</p>
            ))}
          </section>
        )}
      </div>
      {order && <OrderModal p={p} onClose={close} />}
      {view !== null && <Lightbox srcs={p.images.map((x) => goodsSrc(x, true))} start={view} onClose={() => setView(null)} />}
    </div>
  );
}

// «Алиса» → «Алисе» (дательный падеж для кнопки); прочие имена — как вписаны
const who = (n: string) => (/а$/i.test(n) ? n.replace(/а$/i, "е") : /я$/i.test(n) ? n.replace(/я$/i, "е") : n);

// Описание: строки «- …» идут списком, остальные — абзацами
function ProductText({ text }: { text: string }) {
  const lines = text.split(/\n+/).map((t) => t.trim()).filter(Boolean);
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length)
      out.push(
        <ul key={`l${out.length}`} className="pitem__list">
          {list.map((t, i) => (
            <li key={i}>
              <AuthorText text={t} />
            </li>
          ))}
        </ul>,
      );
    list = [];
  };
  for (const l of lines) {
    if (/^[-–—•]\s+/.test(l)) list.push(l.replace(/^[-–—•]\s+/, ""));
    else {
      flush();
      out.push(
        <p key={`p${out.length}`}>
          <AuthorText text={l} />
        </p>,
      );
    }
  }
  flush();
  return <div className="pitem__text">{out}</div>;
}

function OrderModal({ p, onClose }: { p: Product; onClose: () => void }) {
  const c = loadContacts();
  const l = contactLinks(c, p.title);
  const [copied, setCopied] = useState(false);
  // Автор: при «Заказать» — выбор, куда написать Алисе (Telegram или VK). Почта — только если её впишут в админке.
  const ways = [
    { id: "tg", name: `Написать ${who(c.name)} в Telegram`, href: l.tg, text: l.tgText, ico: <IconTelegram size={22} /> },
    { id: "vk", name: `Написать ${who(c.name)} в VK`, href: l.vk, text: l.vkText, ico: <IconVK size={22} /> },
    ...(l.email ? [{ id: "email", name: `Написать ${who(c.name)} на почту`, href: l.email, text: l.emailText, ico: <span className="oway__at">@</span> }] : []),
  ];
  return (
    <Modal title="Заказ" onClose={onClose}>
      <p className="oway__lead">
        Напишите официальному представителю Паля Городенского – <b>{who(c.name)}</b>. Сроки изготовления, способы оплаты и доставки обсуждаются в личной переписке.
      </p>
      <div className="oway__list">
        {ways.map((w) =>
          w.href ? (
            <a key={w.id} href={w.href} target={w.id === "email" ? undefined : "_blank"} rel="noopener noreferrer" className="oway">
              <span className="oway__ico">{w.ico}</span>
              <span className="oway__txt">
                <b>{w.name}</b>
                <small>{w.text}</small>
              </span>
            </a>
          ) : (
            <span key={w.id} className="oway is-off">
              <span className="oway__ico">{w.ico}</span>
              <span className="oway__txt">
                <b>{w.name}</b>
                <small>Контакт появится скоро</small>
              </span>
            </span>
          ),
        )}
      </div>
      <div className="oway__msg">
        <span className="field__label">Готовое сообщение — можно скопировать:</span>
        <p className="guard-off">{l.msg}</p>
        <button
          type="button"
          className="ways__btn"
          onClick={() => {
            navigator.clipboard?.writeText(l.msg).then(
              () => setCopied(true),
              () => setCopied(false),
            );
          }}
        >
          {copied ? "Скопировано" : "Скопировать"}
        </button>
      </div>
    </Modal>
  );
}
