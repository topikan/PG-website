"use client";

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
// Каталог произведений на главной: порциями по 12, кнопка «Показать ещё» догружает следующие ниже.
// Когда будет сервер, порции будут запрашиваться у базы, а не фильтроваться в браузере.
export default function WorksGrid({
  title,
  withTabs = false,
  pageSize = 12,
}: {
  title?: string;
  withTabs?: boolean;
  pageSize?: number;
}) {
  const [format, setFormat] = useState<"all" | Format>("all");
  const [shown, setShown] = useState(pageSize);
  useEffect(() => setShown(pageSize), [format, pageSize]);

  const list = useMemo(
    () => works.filter((w) => format === "all" || w.formats.includes(format)),
    [format],
  );

  return (
    <section className="block works" id="works" aria-label={title || "Произведения"}>
      {(title || withTabs) && (
        <div className="block__head">
          {title && <h2 className="block__title">{title}</h2>}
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
          <button className="btn btn--outline" onClick={() => setShown((n) => n + pageSize)}>
            Показать ещё ({list.length - shown})
          </button>
        </div>
      )}
    </section>
  );
}
