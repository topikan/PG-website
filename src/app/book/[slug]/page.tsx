import type { Metadata } from "next";
import { getWork, works } from "@/data/works";
import BookView from "@/components/views/BookView";

export function generateStaticParams() {
  return works.map((w) => ({ slug: w.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const w = getWork(slug);
  return { title: w ? `${w.title}${w.part ? ` (${w.part.toLowerCase()})` : ""}` : "Книга" };
}

// Одна страница на произведение: описание, версии, эпизоды с доступом, комментарии
export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <BookView slug={slug} />;
}
