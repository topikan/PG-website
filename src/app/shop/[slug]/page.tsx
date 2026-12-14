import type { Metadata } from "next";
import { getWork, works } from "@/data/works";
import ShopItemView from "@/components/views/ShopItemView";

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
  return <ShopItemView slug={slug} />;
}
