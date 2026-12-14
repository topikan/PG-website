import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { works } from "@/data/works";
import { Badge } from "@/components/WorkCard";
import CoverZoom from "@/components/CoverZoom";

export function generateStaticParams() {
  return works.map((w) => ({ slug: w.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const w = works.find((x) => x.slug === slug);
  return { title: w ? `${w.title}${w.part ? `. ${w.part}` : ""}` : "Книга" };
}

export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const w = works.find((x) => x.slug === slug);
  if (!w) notFound();
  return (
    <div className="container page">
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
            {w.duration && <span>{w.duration}</span>}
          </div>
        </div>
        <div className="book__body">
          <p className="book__short">{w.short}</p>
          <div className="placeholder">
            <div className="placeholder__stage">Этап 3</div>
            <p>Здесь будут главы, плеер, видео и комментарии.</p>
          </div>
          <Link href="/works/" className="btn btn--ghost">
            ← Ко всем произведениям
          </Link>
        </div>
      </div>
    </div>
  );
}
