"use client";

import { useAccount } from "@/components/RoleProvider";
import { findWork, useCatalogVersion } from "@/lib/catalog";
import Reader from "@/components/reader/Reader";
import AdultGate from "@/components/AdultGate";
import { Placeholder } from "@/components/Blocks";

// Читалка книги. Текст главы — с сервера; пока его там нет — честная пометка, без тестового текста.
export default function ReadView({ slug }: { slug: string }) {
  const { ready } = useAccount();
  useCatalogVersion(ready);
  const w = findWork(slug);
  if (!w || !w.chapters?.some((c) => c.formats.includes("text"))) return <Placeholder title="Текста нет" stage="404" />;
  const texts = Object.fromEntries(
    w.chapters
      .filter((c) => c.formats.includes("text"))
      .map((c) => [
        c.slug,
        c.text?.trim() ? c.text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean) : ["Текст этой главы скоро появится на сайте."],
      ]),
  );
  return (
    <>
      <Reader key={`${w.slug}-${ready}`} work={w} texts={texts} />
      <AdultGate adult={!!w.adult || !!w.chapters.some((c) => c.adult)} />
    </>
  );
}
