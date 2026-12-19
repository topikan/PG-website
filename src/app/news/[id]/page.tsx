import type { Metadata } from "next";
import NewsPost from "@/components/news/NewsPost";
import { readKey } from "@/server/content";

// своя страница у каждой новости: на неё можно ставить ссылку со слайда
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const list = readKey("news");
  const p = Array.isArray(list) ? (list as { id?: string; title?: string }[]).find((x) => x?.id === id) : undefined;
  return { title: p?.title ? `${p.title} — Новости` : "Новости" };
}

export default async function NewsPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <NewsPost id={id} />;
}
