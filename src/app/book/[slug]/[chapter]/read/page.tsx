import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getChapter, getWork, works } from "@/data/works";
import { testParagraphs } from "@/lib/testText";
import Reader from "@/components/reader/Reader";

type Params = { params: Promise<{ slug: string; chapter: string }> };

// Читалка есть только у глав с текстом
export function generateStaticParams() {
  return works.flatMap((w) =>
    (w.chapters || []).filter((c) => c.formats.includes("text")).map((c) => ({ slug: w.slug, chapter: c.slug })),
  );
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, chapter } = await params;
  const w = getWork(slug);
  const c = w && getChapter(w, chapter);
  return { title: c && w ? `Читать: ${c.label}. ${c.title} — ${w.title}` : "Читалка" };
}

export default async function ReadPage({ params }: Params) {
  const { slug, chapter } = await params;
  const w = getWork(slug);
  const c = w && getChapter(w, chapter);
  if (!w || !c || !c.formats.includes("text")) notFound();
  return <Reader work={w} chapter={c} paragraphs={testParagraphs(`${w.slug}/${c.slug}`)} />;
}
