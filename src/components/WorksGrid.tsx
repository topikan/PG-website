"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { works, type Format } from "@/data/works";
import WorkCard from "./WorkCard";

const tabs: { id: "all" | Format; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "audio", label: "Аудио" },
  { id: "text", label: "Текст" },
  { id: "video", label: "Видео" },
];

// На главной — просто лента обложек, как на макете автора.
// На странице «Произведения» сверху добавляются вкладки по формату.
// Порции: на главной — первые 12 и ссылка на все, в каталоге — по 18 с кнопкой «Показать ещё».
// Когда будет сервер, порции будут запрашиваться у базы, а не фильтроваться в браузере.
export default function WorksGrid({
  title,
  withTabs = false,
  pageSize = 18,
  homeLimit,
}: {
  title?: string;
  withTabs?: boolean;
  pageSize?: number;
  homeLimit?: number;
}) {
  const [format, setFormat] = useState<"all" | Format>("all");
  const [shown, setShown] = useState(homeLimit ?? pageSize);
  useEffect(() => setShown(homeLimit ?? pageSize), [format, homeLimit, pageSize]);

  const list = useMemo(
    () => works.filter((w) => format === "all" || w.formats.includes(format)),
    [format],
  );

  return (
    <section className="block" aria-label={title || "Произведения"}>
      {(title || withTabs) && (
        <div className="block__head">
          {title && <h1 className="block__title">{title}</h1>}
          {withTabs && (
            <div className="tabs" role="tablist" aria-label="Формат">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={format === t.id}
                  className={`tab ${format === t.id ? "is-active" : ""}`}
                  onClick={() => setFormat(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid">
        {list.slice(0, shown).map((w) => (
          <WorkCard key={w.slug} work={w} />
        ))}
      </div>

      {list.length > shown && (
        <div className="more">
          {homeLimit ? (
            <Link href="/works/" className="btn btn--outline">
              Все произведения ({list.length}) →
            </Link>
          ) : (
            <button className="btn btn--outline" onClick={() => setShown((n) => n + pageSize)}>
              Показать ещё
            </button>
          )}
        </div>
      )}
    </section>
  );
}
