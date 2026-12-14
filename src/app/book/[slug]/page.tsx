import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getWork, works } from "@/data/works";
import WorkCard from "@/components/WorkCard";
import CoverZoom from "@/components/CoverZoom";
import Episodes, { StartButtons } from "@/components/book/Episodes";
import { Placeholder } from "@/components/Blocks";
import AdultGate from "@/components/AdultGate";
import FollowButton from "@/components/book/FollowButton";
import RichText from "@/components/RichText";

export function generateStaticParams() {
  return works.map((w) => ({ slug: w.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const w = getWork(slug);
  return { title: w ? `${w.title}${w.part ? ` (${w.part.toLowerCase()})` : ""}` : "Книга" };
}

const unitShort: Record<string, string> = { глава: "гл.", рассказ: "расск.", серия: "сер.", эпизод: "эпиз." };

// Одна страница на произведение: описание, версии, эпизоды с доступом, комментарии
export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const w = getWork(slug);
  if (!w) notFound();
  const sameSeries = w.series ? works.filter((x) => x.series === w.series && x.slug !== w.slug) : [];
  const count = w.chapters?.length || 0;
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
            {w.part && <span className="book__part">{w.part}</span>}
          </h1>
          {w.authors && <div className="book__authors">{w.authors}</div>}
          <div className="book__meta">
            {w.adult && <span className="badge badge--adult">18+</span>}
            <span>{w.short}</span>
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
            <p className="book__short">{w.annotation || w.short}</p>
          )}
          {w.notice && <p className="book__notice">{w.notice}</p>}
          <StartButtons work={w} />
          <FollowButton slug={w.slug} />
        </div>
      </div>

      <Episodes work={w} />

      <section className="block">
        <div className="block__head">
          <h2 className="block__title">Комментарии</h2>
        </div>
        <Placeholder title="" stage="Этап 7" inline>
          <p>Комментировать можно после регистрации. Новые комментарии — сверху, у подписчиков звезда на аватаре.</p>
        </Placeholder>
      </section>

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
