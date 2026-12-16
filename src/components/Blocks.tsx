import { posStyle, type Pos } from "@/lib/framing";
import Link from "next/link";

// Рекламный слот. hidden=true — слот выключен в админке и на сайте не отображается.
export function AdBanner({
  title,
  text,
  cta,
  href,
  hidden,
  image,
  pos,
}: {
  title: string;
  text: string;
  cta: string;
  href: string;
  hidden?: boolean;
  image?: string;
  pos?: Pos;
}) {
  if (hidden) return null;
  const external = /^https?:\/\//.test(href);
  const safe = external || (href.startsWith("/") && !href.startsWith("//")) ? href : "/";
  return (
    <aside className={`ad block ${image ? "ad--img" : ""}`} aria-label="Реклама">
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="ad__img" src={image} alt="" style={posStyle(pos)} draggable={false} />
      )}
      <div className="ad__text">
        <div className="ad__title">{title}</div>
        <p>{text}</p>
      </div>
      {cta &&
        (external ? (
          <a href={safe} className="btn btn--red" target="_blank" rel="noopener noreferrer">
            {cta}
          </a>
        ) : (
          <Link href={safe} className="btn btn--red">
            {cta}
          </Link>
        ))}
    </aside>
  );
}

export function SubscribeBanner() {
  return (
    <section className="subscribe block">
      <div>
        <div className="subscribe__title">
          Всё творчество — <span>300 ₽ в месяц</span>
        </div>
        <p>Все книги, аудиофильмы и видео целиком. Значок подписчика в комментариях.</p>
      </div>
      <Link href="/subscribe/" className="btn btn--red btn--lg">
        Оформить подписку
      </Link>
    </section>
  );
}

// Заглушка для разделов, которые будут готовы на следующих этапах
export function Placeholder({
  title,
  stage,
  children,
  inline,
}: {
  title: string;
  stage: string;
  children?: React.ReactNode;
  inline?: boolean;
}) {
  // inline — небольшой блок внутри страницы, без заголовка и кнопки «На главную»
  if (inline)
    return (
      <div className="placeholder">
        <div className="placeholder__stage">{stage}</div>
        {children}
      </div>
    );
  return (
    <div className="container page">
      <h1 className="page__title">{title}</h1>
      <div className="placeholder">
        <div className="placeholder__stage">{stage}</div>
        <p>Раздел в разработке.</p>
        {children}
        <Link href="/" className="btn btn--ghost">
          На главную
        </Link>
      </div>
    </div>
  );
}
