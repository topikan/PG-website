import { posStyle, type Pos } from "@/lib/framing";
import { asset } from "@/lib/asset";
import { PRICE_TEXT } from "@/data/payment";
import Link from "next/link";

/*
  Круглая картинка слева в баннере (аватарка канала, магазина, подписки) — одного размера у всех, для симметрии.
  Пока автор не прислал картинку — знак ПГ.
*/
function BannerAva({ src }: { src?: string }) {
  return (
    <span className="bava" aria-hidden>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src.startsWith("/") ? asset(src) : src} alt="" draggable={false} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="bava__mark" src={asset("/brand/pg-mark.svg")} alt="" draggable={false} />
      )}
    </span>
  );
}

// Рекламный слот. hidden=true — слот выключен в админке и на сайте не отображается.
export function AdBanner({
  title,
  kicker,
  text,
  cta,
  href,
  hidden,
  image,
  pos,
  avatar,
}: {
  title: string;
  kicker?: string;
  text: string;
  cta: string;
  href: string;
  hidden?: boolean;
  image?: string;
  pos?: Pos;
  avatar?: string;
}) {
  if (hidden) return null;
  const external = /^https?:\/\//.test(href);
  const internal = href.startsWith("/") && !href.startsWith("//");
  const safe = external || internal ? href : "";
  return (
    <aside className={`ad block ad--ava ${image ? "ad--img" : ""}`} aria-label="Реклама">
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="ad__img" src={image} alt="" style={posStyle(pos)} draggable={false} />
      )}
      <BannerAva src={avatar} />
      <div className="ad__text">
        {kicker && <div className="ad__kicker">{kicker}</div>}
        <div className="ad__title">{title}</div>
        {/* каждая строка — отдельный абзац («потом чуть ниже…» — просьба автора) */}
        {text
          .split("\n")
          .filter((t) => t.trim())
          .map((t, i) => (
            <p key={i}>{t}</p>
          ))}
      </div>
      {cta &&
        safe &&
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
    <section className="subscribe block ad--ava">
      <BannerAva src={undefined /* иллюстрацию пришлёт автор */} />
      <div className="subscribe__body">
        <div className="subscribe__title">
          Всё творчество — <span>{PRICE_TEXT}</span>
        </div>
        <p>Все книги, аудиофильмы и видео целиком. Значок подписчика в комментариях.</p>
      </div>
      <Link href="/subscribe/" className="btn btn--red btn--lg">
        Оформить платную подписку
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
