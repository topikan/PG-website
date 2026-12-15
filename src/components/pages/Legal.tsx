// Юридические страницы — шаблон. Перед запуском текст должен проверить юрист под страну и форму работы автора.
export type LegalSec = { h: string; p: string[] };

export default function Legal({ title, updated, secs }: { title: string; updated: string; secs: LegalSec[] }) {
  return (
    <div className="container page legal">
      <p className="tpl-note">Текст-шаблон: перед запуском сайта его проверит юрист.</p>
      <h1 className="page__title">{title}</h1>
      <p className="legal__upd">Редакция от {updated}</p>
      <div className="legal__body">
        {secs.map((s, i) => (
          <section key={s.h}>
            <h2>
              {i + 1}. {s.h}
            </h2>
            {s.p.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
