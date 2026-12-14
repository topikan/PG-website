import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getWork, works } from "@/data/works";
import WorkCard, { Badge } from "@/components/WorkCard";
import CoverZoom from "@/components/CoverZoom";
import ChapterList from "@/components/book/ChapterList";
import { PlayFromStart } from "@/components/book/ChapterActions";
import { Placeholder } from "@/components/Blocks";

export function generateStaticParams() {
  return works.map((w) => ({ slug: w.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const w = getWork(slug);
  return { title: w ? `${w.title}${w.part ? `. ${w.part}` : ""}` : "Книга" };
}

const unitTitle: Record<string, string> = { глава: "Главы", рассказ: "Рассказы", серия: "Серии", эпизод: "Эпизоды" };

export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const w = getWork(slug);
  if (!w) notFound();
  const sameSeries = w.series ? works.filter((x) => x.series === w.series && x.slug !== w.slug) : [];
  const count = w.chapters?.length || 0;

  return (
    <div className="container page">
      <nav className="crumbs" aria-label="Навигация">
        <Link href="/works/">Произведения</Link>
        <span>/</span>
        <span>
          {w.title}
          {w.part ? `. ${w.part}` : ""}
        </span>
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
            <Badge access={w.access} />
            {w.adult && <span className="badge badge--adult">18+</span>}
            {count > 0 && (
              <span>
                {count} {w.unit === "серия" ? "сер." : w.unit === "рассказ" ? "расск." : "гл."}
              </span>
            )}
            {w.duration && <span>{w.duration}</span>}
          </div>
        </div>
        <div className="book__body">
          <p className="book__short">{w.annotation || w.short}</p>
          <div className="book__actions">
            <PlayFromStart work={w} />
          </div>
        </div>
      </div>

      <section className="block">
        <div className="block__head">
          <h2 className="block__title">{unitTitle[w.unit || "глава"]}</h2>
        </div>
        <ChapterList work={w} />
      </section>

      <section className="block">
        <div className="block__head">
          <h2 className="block__title">Комментарии</h2>
        </div>
        <Placeholder title="" stage="Этап 7" inline>
          <p>Комментарии к книге: бесплатные — после регистрации, платные — для подписчиков. Значок подписчика у аватара.</p>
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

      <Link href="/works/" className="btn btn--ghost back-btn">
        ← Ко всем произведениям
      </Link>
    </div>
  );
}
