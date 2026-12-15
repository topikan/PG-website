"use client";

import Link from "next/link";
import { useAccount } from "@/components/RoleProvider";
import { findWork, useCatalogVersion } from "@/lib/catalog";
import CoverZoom from "@/components/CoverZoom";
import RichText from "@/components/RichText";
import { Placeholder } from "@/components/Blocks";

// Страница бумажной книги в магазине. Сам заказ появится на этапе магазина.
export default function ShopItemView({ slug }: { slug: string }) {
  const { ready } = useAccount();
  useCatalogVersion(ready);
  const w = findWork(slug);
  if (!w || !w.paper) return <Placeholder title="Книга не найдена" stage="404" />;
  const name = `${w.title}${w.part ? ` (${w.part.toLowerCase()})` : ""}`;
  return (
    <div className="container page">
      <nav className="crumbs" aria-label="Навигация">
        <Link href="/shop/">Магазин</Link>
        <span>/</span>
        <span>{name}</span>
      </nav>
      <div className="book">
        <div className="book__cover">
          <CoverZoom work={w} />
        </div>
        <div className="book__head">
          <div className="shopitem__kicker">Бумажная книга</div>
          <h1 className="book__title">
            {w.title}
            {w.part && <span className="book__part">{w.part}</span>}
          </h1>
          <div className="book__meta">
            <span>{w.short}</span>
          </div>
        </div>
        <div className="book__body">
          {w.about && (
            <div className="book__about">
              <p>
                <RichText text={w.about[0]} />
              </p>
            </div>
          )}
          <div className="shopitem__box">
            <div className="shopitem__price">Цена появится позже</div>
            <p>
              Заказать можно будет всем — и гостям сайта, и зарегистрированным пользователям, и платным подписчикам. Заявка придёт автору, он свяжется с вами и
              договорится о доставке.
            </p>
            <button className="btn btn--red btn--lg" disabled>
              Заказать — скоро
            </button>
          </div>
          <Link href={`/book/${w.slug}/`} className="btn btn--ghost">
            ← Слушать и читать на сайте
          </Link>
        </div>
      </div>
    </div>
  );
}
