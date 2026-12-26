"use client";

import { rememberFrom } from "@/lib/gate";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { findWork, useCatalogVersion } from "@/lib/catalog";
import { photoUrls, type PhotoItem } from "@/lib/media";
import { canOpen, levelOf, needs } from "@/lib/access";
import { useAccount, useRole } from "../RoleProvider";
import AuthorText from "../AuthorText";
import AccessModal from "../auth/AccessModal";
import Lightbox from "../shop/Lightbox";
import { Placeholder } from "../Blocks";

/*
  Статья энциклопедии: текст с картинками в любом месте (строка [[фото … | подпись]]),
  подписи под картинками — мельче и курсивом, ссылки на книги сайта и внешние сайты.
  Текст отдаёт сервер — только тем, кому статья открыта.
*/
const PIC = /^\[\[фото (photo\/[a-f0-9]{32}\.jpg)\s*(?:\|\s*([\s\S]*?))?\]\]$/;

export default function Article({ slug, ch }: { slug: string; ch: string }) {
  const { ready } = useAccount();
  const { role } = useRole();
  useCatalogVersion(ready);
  const [text, setText] = useState<string | null>(null);
  const [pics, setPics] = useState<Record<string, PhotoItem>>({});
  const [view, setView] = useState<number | null>(null);
  const router = useRouter();
  const [gate, setGate] = useState<"register" | null>(null);
  const w = findWork(slug);
  const c = w?.chapters?.find((x) => x.slug === ch);
  const open = !!w && !!c && canOpen(role, w, c, "text") === "full";
  useEffect(() => {
    if (!ready || !open) return;
    let live = true;
    setText(null);
    api<{ texts: Record<string, string> }>(`texts/?work=${encodeURIComponent(slug)}`).then((r) => live && setText(r.ok ? r.data.texts?.[ch] || "" : ""));
    photoUrls(slug, ch).then((r) => live && r && setPics(Object.fromEntries(r.filter((x) => x.key).map((x) => [x.key!, x]))));
    return () => {
      live = false;
    };
  }, [ready, open, slug, ch, role]);

  if (!ready) return <div className="container page"><div className="auth__skeleton" aria-hidden /></div>;
  if (!w || !c || (w.draft && role !== "subscriber")) return <Placeholder title="Такой статьи нет" stage="404" />;
  const all = (w.chapters || []).filter((x) => !x.soon && x.title.trim());
  const i = all.findIndex((x) => x.slug === ch);
  const prev = all[i - 1];
  const next = all[i + 1];
  const blocks = (text || "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const figs = blocks.map((b) => b.match(PIC)).filter(Boolean) as RegExpMatchArray[];
  const figSrcs = figs.map((m) => pics[m[1]]?.full).filter(Boolean) as string[];
  return (
    <div className="container page art">
      <nav className="crumbs" aria-label="Навигация">
        <Link href="/#works">Творчество</Link>
        <span>/</span>
        <Link href={`/book/${w.slug}/`}>{w.title}</Link>
        <span>/</span>
        <span>{c.title}</span>
      </nav>
      <article className="art__body">
        <h1 className="art__title">{c.title}</h1>
        {!open ? (
          <div className="cmts__guest">
            <p>{needs(role, levelOf(w, c, "text")) === "register" ? role === "pending" ? "Статья откроется после подтверждения почты." : "Статья откроется после бесплатной регистрации на сайте." : "Статья откроется после оформления платной подписки."}</p>
            <button className="btn btn--red btn--sm" onClick={() => {
                if (needs(role, levelOf(w, c, "text")) === "register") return setGate("register");
                rememberFrom({ href: `/book/${w.slug}/a/${c.slug}/`, name: c.title });
                router.push("/subscribe/");
              }}>
              {needs(role, levelOf(w, c, "text")) === "register" ? (role === "pending" ? "Подтвердить почту" : "Зарегистрироваться") : "Оформить подписку"}
            </button>
          </div>
        ) : text === null ? (
          <div className="auth__skeleton" aria-hidden />
        ) : !blocks.length ? (
          <p className="eps__empty">Текст статьи скоро появится.</p>
        ) : (
          blocks.map((b, k) => {
            const m = b.match(PIC);
            if (m) {
              const p = pics[m[1]];
              const idx = p?.full ? figSrcs.indexOf(p.full) : -1;
              return (
                <figure key={k} className="art__fig">
                  {p ? (
                    <button className="art__pic" onClick={() => idx >= 0 && setView(idx)} aria-label="Открыть картинку">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.full} alt={m[2] || ""} loading="lazy" draggable={false} onContextMenu={(e) => e.preventDefault()} />
                    </button>
                  ) : (
                    <div className="art__ph" aria-hidden />
                  )}
                  {m[2]?.trim() && (
                    <figcaption>
                      <AuthorText text={m[2].trim()} />
                    </figcaption>
                  )}
                </figure>
              );
            }
            return <Block key={k} text={b} />;
          })
        )}
      </article>
      <nav className="art__nav" aria-label="Другие статьи">
        {prev ? (
          <Link href={`/book/${w.slug}/a/${prev.slug}/`} className="btn btn--ghost">
            ← {prev.title}
          </Link>
        ) : (
          <span />
        )}
        <Link href={`/book/${w.slug}/`} className="btn btn--ghost">
          Все статьи
        </Link>
        {next ? (
          <Link href={`/book/${w.slug}/a/${next.slug}/`} className="btn btn--ghost">
            {next.title} →
          </Link>
        ) : (
          <span />
        )}
      </nav>
      {view !== null && <Lightbox srcs={figSrcs} start={view} onClose={() => setView(null)} />}
      {gate && <AccessModal initial={gate} onClose={() => setGate(null)} />}
    </div>
  );
}

// абзац статьи: строка «## …» — заголовок раздела, строки с "- " (или "– ", "— ", "• ") — список, остальное — текст с переносами
const LI = /^\s*[-–—•]\s+/;
const HEAD = /^\s*##\s+(?=\S)/;
type G = { kind: "h" | "list" | "p"; lines: string[] };
function Block({ text }: { text: string }) {
  const groups: G[] = [];
  for (const l of text.split("\n")) {
    const kind: G["kind"] = HEAD.test(l) ? "h" : LI.test(l) ? "list" : "p";
    const v = kind === "h" ? l.replace(HEAD, "") : kind === "list" ? l.replace(LI, "") : l;
    const g = groups[groups.length - 1];
    if (g && g.kind === kind && kind !== "h") g.lines.push(v);
    else groups.push({ kind, lines: [v] });
  }
  return (
    <>
      {groups.map((g, i) =>
        g.kind === "h" ? (
          <h2 key={i} className="art__h">
            <AuthorText text={g.lines[0]} />
          </h2>
        ) : g.kind === "list" ? (
          <ul key={i} className="art__ul">
            {g.lines.map((l, j) => (
              <li key={j}>
                <AuthorText text={l} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            {g.lines.map((l, j) => (
              <span key={j}>
                {j > 0 && <br />}
                <AuthorText text={l} />
              </span>
            ))}
          </p>
        ),
      )}
    </>
  );
}
