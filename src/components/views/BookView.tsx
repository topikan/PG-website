"use client";

import Link from "next/link";
import { useAccount } from "@/components/RoleProvider";
import { catalog, findWork, useCatalogVersion } from "@/lib/catalog";
import WorkCard from "@/components/WorkCard";
import CoverZoom from "@/components/CoverZoom";
import Episodes, { StartButtons } from "@/components/book/Episodes";
import Encyclopedia from "@/components/book/Encyclopedia";
import AdultGate from "@/components/AdultGate";
import FollowButton from "@/components/book/FollowButton";
import { LikeButton } from "@/components/Likes";
import { useEffect } from "react";
import { markWorkSeen } from "@/lib/updates";
import RichText from "@/components/RichText";
import Comments from "@/components/comments/Comments";
import { Placeholder } from "@/components/Blocks";

// что «выходит по мере готовности», если автор не вписал своё слово
const UNIT_PLURAL: Record<string, string> = { глава: "главы", рассказ: "рассказы", серия: "серии", эпизод: "эпизоды", запись: "записи", страница: "страницы" };

// Страница произведения. Данные — из каталога, который автор правит в админке.
export default function BookView({ slug }: { slug: string }) {
  const { ready } = useAccount();
  useCatalogVersion(ready);
  const w = findWork(slug);
  // открыл книгу — метка «Новое» с неё снимается
  useEffect(() => {
    if (ready && w) markWorkSeen(w.slug);
  }, [ready, w]);
  // новой книги нет во встроенном списке — ждём данные с сервера, а не показываем «404» на миг
  if (!w && !ready) return <div className="container page"><div className="auth__skeleton" aria-hidden /></div>;
  if (!w || (w.draft && ready && !localStorage.getItem("pg-admin")))
    return <Placeholder title="Произведение не найдено" stage="404" />;
  // другие книги серии: та же «Серия» (без учёта регистра и пробелов) или книга выбрана в «Связанные книги» (в любую сторону)
  const key = (s?: string) => (s || "").trim().toLowerCase();
  const sameSeries = catalog().filter(
    (x) => x.slug !== w.slug && !x.draft && ((key(w.series) && key(x.series) === key(w.series)) || w.related?.includes(x.slug) || x.related?.includes(w.slug)),
  );
  // «Вместо пролога» (без номера) не считаем главой; если номеров нет совсем (как в «Послесловии») — считаем всё
  const name = `${w.title}${w.part ? ` (${w.part.toLowerCase()})` : ""}`;

  return (
    <div className="container page">
      <AdultGate adult={!!w.adult || !!w.chapters?.some((c) => c.adult)} />
      <nav className="crumbs" aria-label="Навигация">
        <Link href="/#works">Творчество</Link>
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
          <div className="book__meta">
            <span className="book__genre">{w.short}</span>
            {w.adult && w.warning && <span className="book__warn">{w.warning}</span>}
            {w.duration && <span>{w.duration}</span>}
          </div>
          {w.status && (
            <div className={`book__status book__status--${w.status === "done" ? "done" : "ongoing"}`}>
              {w.statusText?.trim() ? w.statusText.trim() : w.status === "done" ? "Проект завершён" : `Проект в работе, ${(w.statusWhat || UNIT_PLURAL[w.unit || "глава"] || "главы").trim()} выходят по мере готовности`}
            </div>
          )}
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
          {!w.encyclopedia && <StartButtons work={w} />}
          <div className="book__acts">
            <LikeButton slug={w.slug} />
            <FollowButton slug={w.slug} />
          </div>
        </div>
      </div>

      {w.encyclopedia ? <Encyclopedia work={w} /> : <Episodes work={w} />}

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
        ← Ко всему творчеству
      </Link>
    </div>
  );
}
