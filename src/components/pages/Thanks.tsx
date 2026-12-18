"use client";

import { siteThanks, useSiteVersion } from "@/lib/site";
import { isMedia, mediaSrc } from "@/lib/store";
import { IconHeart, IconStar } from "../Icons";
import Rich from "../Rich";

// длинное письмо не влезает в узкую колонку — карточка становится шире
const thankSize = (text?: string) => {
  const n = (text || "").replace(/\s+/g, " ").trim().length;
  return n > 420 ? " thank--wide" : n > 180 ? " thank--mid" : "";
};

// «Благодарности» — список ведёт автор в админке («Страницы» → «Благодарности»)
export default function Thanks() {
  useSiteVersion();
  const t = siteThanks();
  const empty = !t.lead && !t.helpers.length && !t.patrons.length;
  return (
    <div className="container page thanks">
      <section className="thanks__hero">
        <IconHeart size={40} />
        <h1 className="thanks__title">Благодарности</h1>
        {t.lead && (
          <div className="thanks__lead">
            <Rich text={t.lead} />
          </div>
        )}
      </section>

      {empty && <p className="thanks__empty">Скоро здесь появятся имена людей, которые помогают автору.</p>}

      {t.helpers.length > 0 && (
        <div className="thanks__grid">
          {t.helpers.map((h, i) => (
            <article key={i} className={"thank" + thankSize(h.text)}>
              {h.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="thank__photo" src={isMedia(h.photo) ? mediaSrc(h.photo) : h.photo} alt="" />
              ) : (
                <div className="thank__mark" aria-hidden>
                  {h.name.replace(/[^A-Za-zА-Яа-яЁё0-9]/g, "").slice(0, 1).toUpperCase() || "♥"}
                </div>
              )}
              <h2 className="thank__name">{h.name}</h2>
              {h.role && <div className="thank__role">{h.role}</div>}
              {h.text && (
                <div className="thank__text">
                  <Rich text={h.text} />
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {t.patrons.length > 0 && (
        <section className="block">
          <div className="block__head">
            <h2 className="block__title">
              <IconStar size={22} /> {t.patronsTitle || "Платные подписчики"}
            </h2>
          </div>
          <ul className="patrons">
            {t.patrons.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
