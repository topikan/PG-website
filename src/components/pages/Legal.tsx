"use client";

import { sitePages, useSiteVersion } from "@/lib/site";
import Rich from "../Rich";

// Политика и соглашение — текст меняется в админке («Страницы» → «Документы»). Перед запуском стоит показать юристу.
export default function Legal({ kind, title }: { kind: "privacy" | "terms"; title: string }) {
  useSiteVersion();
  const d = sitePages()[kind];
  return (
    <div className="container page legal">
      <h1 className="page__title">{title}</h1>
      {d.updated && <p className="legal__updated">Редакция от {d.updated}</p>}
      <div className="legal__body">
        {d.secs.map((s, i) => (
          <section key={i}>
            {s.h && (
              <h2>
                {i + 1}. {s.h}
              </h2>
            )}
            <Rich text={s.body} />
          </section>
        ))}
      </div>
    </div>
  );
}
