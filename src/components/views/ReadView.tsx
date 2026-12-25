"use client";

import { useEffect, useState } from "react";
import { useAccount, useRole } from "@/components/RoleProvider";
import { findWork, useCatalogVersion } from "@/lib/catalog";
import { api } from "@/lib/api";
import Reader from "@/components/reader/Reader";
import AdultGate from "@/components/AdultGate";
import { Placeholder } from "@/components/Blocks";

// Читалка книги. Тексты глав отдаёт сервер — и только те, что открыты этому читателю.
export default function ReadView({ slug }: { slug: string }) {
  const { ready } = useAccount();
  const { role } = useRole();
  useCatalogVersion(ready);
  const [server, setServer] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    if (!ready) return;
    setServer(null);
    api<{ texts: Record<string, string> }>(`texts/?work=${encodeURIComponent(slug)}`).then((r) => setServer(r.ok ? r.data.texts || {} : {}));
  }, [slug, ready, role]);
  const w = findWork(slug);
  // новой книги нет во встроенном списке — ждём данные с сервера, а не показываем «404» на миг
  if (!w?.chapters?.some((c) => c.formats.includes("text")) && !ready) return <div className="container page"><div className="auth__skeleton" aria-hidden /></div>;
  if (!w || !w.chapters?.some((c) => c.formats.includes("text"))) return <Placeholder title="Текста нет" stage="404" />;
  if (!server) return <div className="container page"><div className="auth__skeleton" aria-hidden /></div>;
  const texts = Object.fromEntries(
    w.chapters
      .filter((c) => c.formats.includes("text"))
      .map((c) => {
        const t = server[c.slug];
        return [c.slug, t?.trim() ? t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean) : ["Текст этой главы скоро появится на сайте."]];
      }),
  );
  return (
    <>
      <Reader key={`${w.slug}-${role}`} work={w} texts={texts} />
      <AdultGate adult={!!w.adult || !!w.chapters.some((c) => c.adult)} />
    </>
  );
}
