import type { Metadata } from "next";
import { getWork, works } from "@/data/works";
import { defaultProducts } from "@/data/shop";
import ShopItemView from "@/components/views/ShopItemView";

// Страница товара. Товары, добавленные в админке, открываются через 404.html (NotFoundView).
export function generateStaticParams() {
  // товары + бумажные версии книг (ссылки «в официальном магазине автора»)
  const slugs = new Set([...defaultProducts().map((p) => p.slug), ...works.filter((w) => w.paper).map((w) => w.slug)]);
  return [...slugs].map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const w = getWork(slug);
  const p = defaultProducts().find((x) => x.slug === slug);
  return { title: p ? p.title : w ? `${w.title}${w.part ? ` (${w.part.toLowerCase()})` : ""} — бумажная книга` : "Магазин" };
}

export default async function ShopItem({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ShopItemView slug={slug} />;
}
