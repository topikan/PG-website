import type { Metadata } from "next";
import ThanksPost from "@/components/pages/ThanksPost";
import { readKey } from "@/server/content";

// своя страница у каждой благодарности
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const t = readKey("thanks") as { helpers?: { id?: string; name?: string }[] } | null;
  const h = t?.helpers?.find((x) => x?.id === id);
  return { title: h?.name ? `${h.name} — Благодарности` : "Благодарности" };
}

export default async function ThanksPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ThanksPost id={id} />;
}
