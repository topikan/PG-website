import Link from "next/link";
import { asset } from "@/lib/asset";
import type { Work } from "@/data/works";
import { IconHeadphones, IconPlay, IconText } from "./Icons";

const formatIcon = {
  audio: <IconHeadphones size={17} />,
  text: <IconText size={17} />,
  video: <IconPlay size={15} />,
};
const formatText = { audio: "Аудио", text: "Текст", video: "Видео" };

export function Badge({ access }: { access: Work["access"] }) {
  return access === "free" ? (
    <span className="badge badge--free">Бесплатно</span>
  ) : (
    <span className="badge badge--sub">По подписке</span>
  );
}

// Обложка: настоящая (WebP 600 или 1200 px), а пока её нет — заглушка в стиле сайта
export function Cover({ work, large = false }: { work: Work; large?: boolean }) {
  if (work.cover) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className="cover__img"
        src={asset(`${work.cover}-${large ? 1200 : 600}.webp`)}
        alt={`${work.title}${work.part ? `. ${work.part}` : ""}`}
        loading={large ? "eager" : "lazy"}
        decoding="async"
        width={large ? 1200 : 600}
        height={large ? 1800 : 900}
      />
    );
  }
  return (
    <div className="cover__ph" style={{ ["--tint" as string]: work.tint }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="cover__mark" src={asset("/brand/pg-mark.svg")} alt="" />
      <div className="cover__title">{work.title}</div>
      {work.part && <div className="cover__part">{work.part}</div>}
    </div>
  );
}

// Карточка как на макете автора: вся карточка — одна ссылка на страницу книги.
// «Аудио / Текст / Видео» — только обозначение форматов, не кнопки.
export default function WorkCard({ work }: { work: Work }) {
  return (
    <Link href={`/book/${work.slug}/`} className={`card ${work.adult ? "card--adult" : ""}`}>
      <div className="card__cover">
        <Cover work={work} />
        <div className="card__badges">
          <Badge access={work.access} />
          {work.adult && <span className="badge badge--adult">18+</span>}
        </div>
      </div>
      {/* элементы карточки выровнены по строкам общей сетки: заголовки, описания и форматы на одной высоте */}
      <h3 className="card__title">
        {work.title}
        {work.part && <span className="card__part">({work.part.toLowerCase()})</span>}
      </h3>
      <p className="card__short">{work.short}</p>
      <div className="card__formats" aria-label="Форматы">
        {work.formats.map((f) => (
          <span key={f} className="fbtn">
            {formatIcon[f]} {formatText[f]}
          </span>
        ))}
      </div>
    </Link>
  );
}
