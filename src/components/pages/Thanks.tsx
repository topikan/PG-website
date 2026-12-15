import { helpers, patrons } from "@/data/thanks";
import { IconHeart, IconStar } from "../Icons";

// «Благодарности» — люди, без которых не было бы книг и сайта, и стена платных подписчиков
export default function Thanks() {
  return (
    <div className="container page thanks">
      <p className="tpl-note">Пример: автор пришлёт свой список.</p>
      <section className="thanks__hero">
        <IconHeart size={40} />
        <h1 className="thanks__title">Благодарности</h1>
        <p>Книги пишет один человек, но живут они благодаря многим. Спасибо каждому, кто рядом.</p>
      </section>

      <div className="thanks__grid">
        {helpers.map((h) => (
          <article key={h.name} className="thank">
            <div className="thank__mark" aria-hidden>
              {h.name.replace(/[^A-Za-zА-Яа-яЁё]/g, "").slice(0, 1)}
            </div>
            <h2 className="thank__name">{h.name}</h2>
            <div className="thank__role">{h.role}</div>
            {h.text && <p className="thank__text">{h.text}</p>}
          </article>
        ))}
      </div>

      <section className="block">
        <div className="block__head">
          <h2 className="block__title">
            <IconStar size={22} /> Платные подписчики
          </h2>
        </div>
        <p className="thanks__lead">Вы держите этот проект на плаву. Каждое имя здесь — заслуженное.</p>
        <ul className="patrons">
          {patrons.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </section>

      <section className="thanks__last">
        <p>
          И отдельное спасибо всем, кто слушает мои аудиофильмы в наушниках, пишет комментарии и советует книги друзьям.
        </p>
      </section>
    </div>
  );
}
