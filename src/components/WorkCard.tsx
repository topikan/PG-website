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

// Заглушка обложки, пока автор не пришлёт настоящие (1200×1800)
export function Cover({ work }: { work: Work }) {
  if (work.cover) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="cover__img" src={asset(work.cover)} alt={work.title} loading="lazy" />;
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

// Карточка как на макете автора: обложка с меткой, название и описание по центру,
// кнопки форматов на всю ширину. Вся карточка — ссылка на страницу книги.
export default function WorkCard({ work }: { work: Work }) {
  const href = `/book/${work.slug}/`;
  return (
    <article className="card">
      <div className="card__cover">
        <Cover work={work} />
        <div className="card__badges">
          <Badge access={work.access} />
          {work.adult && <span className="badge badge--adult">18+</span>}
        </div>
      </div>
      <div className="card__body">
        <h3 className="card__title">
          <Link href={href} className="card__link">
            {work.title}
            {work.part && <span className="card__part">({work.part.toLowerCase()})</span>}
          </Link>
        </h3>
        <p className="card__short">{work.short}</p>
        <div className="card__formats">
          {work.formats.map((f) => (
            <Link key={f} href={`${href}?format=${f}`} className="fbtn">
              {formatIcon[f]} {formatText[f]}
            </Link>
          ))}
        </div>
      </div>
    </article>
  );
}
