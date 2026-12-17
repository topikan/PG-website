import { helpers, patrons } from "@/data/thanks";
import { IconHeart, IconStar } from "../Icons";

// «Благодарности» — список автор пришлёт сам; пока его нет, разделы со списками не показываются
export default function Thanks() {
  return (
    <div className="container page thanks">
      <section className="thanks__hero">
        <IconHeart size={40} />
        <h1 className="thanks__title">Благодарности</h1>
      </section>

      {helpers.length > 0 && (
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
      )}

      {patrons.length > 0 && (
        <section className="block">
          <div className="block__head">
            <h2 className="block__title">
              <IconStar size={22} /> Платные подписчики
            </h2>
          </div>
          <ul className="patrons">
            {patrons.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
