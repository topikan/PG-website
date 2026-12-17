"use client";

import { siteLinks, sitePages, useSiteVersion } from "@/lib/site";
import Donate from "../Donate";
import { LinkIco } from "../Icons";
import Rich from "../Rich";

/*
  «Контакты»: почта, личные страницы, каналы, донаты. Всё меняется в админке («Страницы» → «Контакты и ссылки»).
*/
export default function Contacts() {
  useSiteVersion();
  const l = siteLinks();
  const c = sitePages().contacts;
  return (
    <div className="container page contacts">
      <h1 className="page__title">Контакты</h1>
      {c.lead && (
        <div className="contacts__lead">
          <Rich text={c.lead} />
        </div>
      )}

      {(l.email || l.personal.length > 0) && <h2 className="contacts__h">Связаться со мной</h2>}
      {l.email && (
        <a href={`mailto:${l.email}`} className="contact contact--main">
          <span className="contact__ico">
            <span className="oway__at">@</span>
          </span>
          <span className="contact__name">Электронная почта</span>
          <span className="contact__handle">{l.email}</span>
          {l.emailText && <span className="contact__text">{l.emailText}</span>}
        </a>
      )}
      {l.personal.length > 0 && (
        <div className={`contacts__grid ${l.personal.length === 2 ? "contacts__grid--two" : ""}`}>
          {l.personal.map((s) => (
            <LinkCard key={s.id} s={s} />
          ))}
        </div>
      )}

      {l.channels.length > 0 && (
        <>
          <h2 className="contacts__h">Мои каналы</h2>
          <div className="contacts__grid">
            {l.channels.map((s) => (
              <LinkCard key={s.id} s={s} />
            ))}
          </div>
        </>
      )}

      <Donate />
    </div>
  );
}

function LinkCard({ s }: { s: { id: string; icon: string; name: string; handle: string; href: string; text: string } }) {
  return (
    <a href={s.href} target="_blank" rel="noopener noreferrer" className={`contact contact--${s.icon}`}>
      <span className="contact__ico">
        <LinkIco icon={s.icon} size={26} />
      </span>
      <span className="contact__name">{s.name}</span>
      {s.handle && <span className="contact__handle">{s.handle}</span>}
      {s.text && <span className="contact__text">{s.text}</span>}
    </a>
  );
}
