"use client";

import { useMemo, useState } from "react";
import { works, type Access, type Format } from "@/data/works";
import WorkCard from "./WorkCard";

const tabs: { id: "all" | Format; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "audio", label: "Аудио" },
  { id: "text", label: "Текст" },
  { id: "video", label: "Видео" },
];

const accessTabs: { id: "all" | Access; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "free", label: "Бесплатные" },
  { id: "sub", label: "По подписке" },
];

export default function WorksGrid({ title = "Произведения", limit }: { title?: string; limit?: number }) {
  const [format, setFormat] = useState<"all" | Format>("all");
  const [access, setAccess] = useState<"all" | Access>("all");

  const list = useMemo(() => {
    const filtered = works.filter(
      (w) => (format === "all" || w.formats.includes(format)) && (access === "all" || w.access === access),
    );
    return limit ? filtered.slice(0, limit) : filtered;
  }, [format, access, limit]);

  return (
    <section className="block" aria-labelledby="works-title">
      <div className="block__head">
        <h2 id="works-title" className="block__title">
          {title}
        </h2>
        <div className="filters">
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
          <div className="segmented" aria-label="Доступ">
            {accessTabs.map((t) => (
              <button
                key={t.id}
                aria-pressed={access === t.id}
                className={`segmented__btn ${access === t.id ? "is-active" : ""}`}
                onClick={() => setAccess(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {list.length ? (
        <div className="grid">
          {list.map((w) => (
            <WorkCard key={w.slug} work={w} />
          ))}
        </div>
      ) : (
        <p className="empty">Ничего не найдено. Попробуйте другой фильтр.</p>
      )}
    </section>
  );
}
