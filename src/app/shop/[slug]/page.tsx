import type { Metadata } from "next";
import { getWork } from "@/data/works";
import { defaultProducts } from "@/data/shop";
import ShopItemView from "@/components/views/ShopItemView";

// Страница товара. Товары, добавленные в админке, открываются через 404.html (NotFoundView).
export function generateStaticParams() {
  return defaultProducts().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const w = getWork(slug);
  const p = defaultProducts().find((x) => x.slug === slug);
  return { title: w ? `${w.title}${w.part ? ` (${w.part.toLowerCase()})` : ""} — бумажная книга` : p ? p.title : "Магазин" };
}

export default async function ShopItem({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ShopItemView slug={slug} />;
}
