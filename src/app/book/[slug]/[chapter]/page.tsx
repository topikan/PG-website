import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getChapter, getWork, works } from "@/data/works";
import { Badge } from "@/components/WorkCard";
import CoverZoom from "@/components/CoverZoom";
import ChapterList from "@/components/book/ChapterList";
import ChapterActions from "@/components/book/ChapterActions";
import { Placeholder } from "@/components/Blocks";
import { IconChevron } from "@/components/Icons";

type Params = { params: Promise<{ slug: string; chapter: string }> };

export function generateStaticParams() {
  return works.flatMap((w) => (w.chapters || []).map((c) => ({ slug: w.slug, chapter: c.slug })));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, chapter } = await params;
  const w = getWork(slug);
  const c = w && getChapter(w, chapter);
  return { title: c && w ? `${c.label}. ${c.title} — ${w.title}` : "Глава" };
}

// Страница главы / рассказа / серии: своя обложка, аннотация, фрагмент, плеер
export default async function ChapterPage({ params }: Params) {
  const { slug, chapter } = await params;
  const w = getWork(slug);
  const c = w && getChapter(w, chapter);
  if (!w || !c) notFound();
  const list = w.chapters || [];
  const i = list.findIndex((x) => x.slug === c.slug);
  const prev = list[i - 1];
  const next = list[i + 1];
  const bookName = `${w.title}${w.part ? `. ${w.part}` : ""}`;

  return (
    <div className="container page">
      <nav className="crumbs" aria-label="Навигация">
        <Link href="/works/">Произведения</Link>
        <span>/</span>
        <Link href={`/book/${w.slug}/`}>{bookName}</Link>
        <span>/</span>
        <span>{c.label}</span>
      </nav>

      <div className="book">
        <div className="book__cover">
          <CoverZoom work={{ ...w, cover: c.cover || w.cover, part: c.label }} />
        </div>
        <div className="book__head">
          <div className="book__kicker">
            {c.label} · {bookName}
          </div>
          <h1 className="book__title">{c.title}</h1>
          <div className="book__meta">
            <Badge access={c.access} />
            {(c.adult || w.adult) && <span className="badge badge--adult">18+</span>}
            {c.duration && <span>{c.duration}</span>}
          </div>
        </div>
        <div className="book__body">
          <p className="book__short">{c.annotation}</p>
          <ChapterActions work={w} chapter={c} />
        </div>
      </div>

      <nav className="pager" aria-label="Соседние главы">
        {prev ? (
          <Link href={`/book/${w.slug}/${prev.slug}/`} className="pager__link">
            <IconChevron dir="left" size={20} />
            <span>
              <small>Назад</small>
              {prev.label}. {prev.title}
            </span>
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link href={`/book/${w.slug}/${next.slug}/`} className="pager__link pager__link--next">
            <span>
              <small>Дальше</small>
              {next.label}. {next.title}
            </span>
            <IconChevron size={20} />
          </Link>
        )}
      </nav>

      <section className="block">
        <div className="block__head">
          <h2 className="block__title">Комментарии</h2>
        </div>
        <Placeholder title="" stage="Этап 7" inline>
          <p>Комментарии к главе. Бесплатные главы — после регистрации, платные — только подписчики.</p>
        </Placeholder>
      </section>

      <section className="block">
        <div className="block__head">
          <h2 className="block__title">Все {w.unit === "серия" ? "серии" : w.unit === "рассказ" ? "рассказы" : "главы"}</h2>
        </div>
        <ChapterList work={w} current={c.slug} />
      </section>
    </div>
  );
}
