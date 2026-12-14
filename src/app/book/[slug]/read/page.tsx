import type { Metadata } from "next";
import { getWork, works } from "@/data/works";
import ReadView from "@/components/views/ReadView";

type Params = { params: Promise<{ slug: string }> };

const hasText = (slug: string) => !!getWork(slug)?.chapters?.some((c) => c.formats.includes("text"));

// Читалка всей книги — у книг, где есть текст. Стартовая глава — ?ch=glava-2
export function generateStaticParams() {
  return works.filter((w) => hasText(w.slug)).map((w) => ({ slug: w.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const w = getWork(slug);
  return { title: w ? `Читать: ${w.title}${w.part ? `. ${w.part}` : ""}` : "Читалка" };
}

export default async function ReadBookPage({ params }: Params) {
  const { slug } = await params;
  return <ReadView slug={slug} />;
}
