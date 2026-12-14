import { works } from "@/data/works";
import ReadRedirect from "@/components/reader/ReadRedirect";

type Params = { params: Promise<{ slug: string; chapter: string }> };

// Старые ссылки «читать главу» ведут в читалку всей книги, сразу на эту главу
export function generateStaticParams() {
  return works.flatMap((w) =>
    (w.chapters || []).filter((c) => c.formats.includes("text")).map((c) => ({ slug: w.slug, chapter: c.slug })),
  );
}

export default async function ReadChapterRedirect({ params }: Params) {
  const { slug, chapter } = await params;
  return <ReadRedirect to={`/book/${slug}/read/?ch=${chapter}`} />;
}
