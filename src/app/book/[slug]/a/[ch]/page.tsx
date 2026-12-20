import type { Metadata } from "next";
import Article from "@/components/book/Article";
import { catalogServer } from "@/server/catalog";

type Params = { params: Promise<{ slug: string; ch: string }> };

// статья энциклопедии (ЕСЗ) — своя страница
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, ch } = await params;
  const w = catalogServer().find((x) => x.slug === slug);
  const c = w?.chapters?.find((x) => x.slug === ch);
  return { title: c ? `${c.title} — ${w!.title}` : "Статья" };
}

export default async function ArticlePage({ params }: Params) {
  const { slug, ch } = await params;
  return <Article slug={slug} ch={ch} />;
}
