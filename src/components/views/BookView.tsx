"use client";

import Link from "next/link";
import { useAccount } from "@/components/RoleProvider";
import { catalog, findWork, useCatalogVersion } from "@/lib/catalog";
import WorkCard from "@/components/WorkCard";
import CoverZoom from "@/components/CoverZoom";
import Episodes, { StartButtons } from "@/components/book/Episodes";
import AdultGate from "@/components/AdultGate";
import FollowButton from "@/components/book/FollowButton";
import { LikeButton } from "@/components/Likes";
import { useEffect } from "react";
import { markWorkSeen } from "@/lib/updates";
import RichText from "@/components/RichText";
import Comments from "@/components/comments/Comments";
import { Placeholder } from "@/components/Blocks";

const unitShort: Record<string, string> = { глава: "гл.", рассказ: "расск.", серия: "сер.", эпизод: "эпиз.", запись: "зап." };

// Страница произведения. Данные — из каталога, который автор правит в админке.
export default function BookView({ slug }: { slug: string }) {
  const { ready } = useAccount();
  useCatalogVersion(ready);
  const w = findWork(slug);
  // открыл книгу — метка «Новое» с неё снимается
  useEffect(() => {
    if (ready && w) markWorkSeen(w.slug);
  }, [ready, w]);
  if (!w || (w.draft && ready && !localStorage.getItem("pg-admin")))
    return <Placeholder title="Произведение не найдено" stage="404" />;
  const sameSeries = w.series ? catalog().filter((x) => x.series === w.series && x.slug !== w.slug) : [];
  // «Вместо пролога» (без номера) не считаем главой; если номеров нет совсем (как в «Послесловии») — считаем всё
  const count = w.chapters?.filter((c) => c.label).length || w.chapters?.length || 0;
  const name = `${w.title}${w.part ? ` (${w.part.toLowerCase()})` : ""}`;

  return (
    <div className="container page">
      <AdultGate adult={!!w.adult || !!w.chapters?.some((c) => c.adult)} />
      <nav className="crumbs" aria-label="Навигация">
        <Link href="/#works">Произведения</Link>
        <span>/</span>
        <span>{name}</span>
      </nav>

      <div className="book">
        <div className="book__cover">
          <CoverZoom work={w} />
        </div>
        <div className="book__head">
          <h1 className="book__title">
            {w.title}
            {/* 18+ — маленькой меткой сверху в конце названия, а не на обложке (по просьбе автора) */}
            {w.adult && (
              <sup className="title18" aria-label="Только для взрослых">
                18+
              </sup>
            )}
            {w.part && <span className="book__part">{w.part}</span>}
          </h1>
          {w.authors && (
            <div className="book__authors">
              <span className="book__authors-k">Авторы:</span> {w.authors}
            </div>
          )}
          {w.status && (
            <div className={`book__status book__status--${w.status === "done" ? "done" : "ongoing"}`}>
              {w.status === "done" ? "Проект завершён" : "Проект в работе, главы выходят по мере готовности"}
            </div>
          )}
          <div className="book__meta">
            <span>{w.short}</span>
            {w.adult && w.warning && <span className="book__warn">{w.warning}</span>}
            {count > 0 && (
              <span>
                {count} {unitShort[w.unit || "глава"]}
              </span>
            )}
            {w.duration && <span>{w.duration}</span>}
          </div>
        </div>
        <div className="book__body">
          {w.about ? (
            <div className="book__about">
              {w.about.map((p, i) => (
                <p key={i}>
                  <RichText text={p} />
                </p>
              ))}
            </div>
          ) : (
            <p className="book__short">
              <RichText text={w.annotation || w.short} />
            </p>
          )}
          {w.notice && (
            <p className="book__notice">
              <RichText text={w.notice} />
            </p>
          )}
          <StartButtons work={w} />
          <div className="book__acts">
            <LikeButton slug={w.slug} />
            <FollowButton slug={w.slug} />
          </div>
        </div>
      </div>

      <Episodes work={w} />

      <Comments slug={w.slug} />

      {sameSeries.length > 0 && (
        <section className="block">
          <div className="block__head">
            <h2 className="block__title">Другие книги серии</h2>
          </div>
          <div className="grid">
            {sameSeries.map((x) => (
              <WorkCard key={x.slug} work={x} />
            ))}
          </div>
        </section>
      )}

      <Link href="/#works" className="btn btn--ghost back-btn">
        ← Ко всем произведениям
      </Link>
    </div>
  );
}
