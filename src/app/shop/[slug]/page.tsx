import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getWork, works } from "@/data/works";
import CoverZoom from "@/components/CoverZoom";
import RichText from "@/components/RichText";

// Страница бумажной книги в магазине. Сам заказ появится на этапе магазина.
export function generateStaticParams() {
  return works.filter((w) => w.paper).map((w) => ({ slug: w.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const w = getWork(slug);
  return { title: w ? `${w.title}${w.part ? ` (${w.part.toLowerCase()})` : ""} — бумажная книга` : "Магазин" };
}

export default async function ShopItem({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const w = getWork(slug);
  if (!w || !w.paper) notFound();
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
              Заказать можно будет всем — гостям, посетителям и подписчикам. Заявка придёт автору, он свяжется с вами и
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
