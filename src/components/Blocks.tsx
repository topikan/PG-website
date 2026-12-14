import Link from "next/link";

// Рекламный слот. hidden=true — слот выключен в админке и на сайте не отображается.
export function AdBanner({
  title,
  text,
  cta,
  href,
  hidden,
}: {
  title: string;
  text: string;
  cta: string;
  href: string;
  hidden?: boolean;
}) {
  if (hidden) return null;
  return (
    <aside className="ad block" aria-label="Реклама">
      <div className="ad__text">
        <div className="ad__title">{title}</div>
        <p>{text}</p>
      </div>
      <Link href={href} className="btn btn--red">
        {cta}
      </Link>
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
