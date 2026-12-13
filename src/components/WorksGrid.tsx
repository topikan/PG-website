"use client";

import { useMemo, useState } from "react";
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
export default function WorksGrid({ title, withTabs = false }: { title?: string; withTabs?: boolean }) {
  const [format, setFormat] = useState<"all" | Format>("all");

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
        {list.map((w) => (
          <WorkCard key={w.slug} work={w} />
        ))}
      </div>
    </section>
  );
}
