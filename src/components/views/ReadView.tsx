"use client";

import { useAccount } from "@/components/RoleProvider";
import { findWork, useCatalogVersion } from "@/lib/catalog";
import { testParagraphs } from "@/lib/testText";
import Reader from "@/components/reader/Reader";
import AdultGate from "@/components/AdultGate";
import { Placeholder } from "@/components/Blocks";

// Читалка книги. Текст главы — из админки; пока его нет — тестовый.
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
        c.text?.trim() ? c.text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean) : testParagraphs(`${w.slug}/${c.slug}`),
      ]),
  );
  return (
    <>
      <Reader key={`${w.slug}-${ready}`} work={w} texts={texts} />
      <AdultGate adult={!!w.adult || !!w.chapters.some((c) => c.adult)} />
    </>
  );
}
