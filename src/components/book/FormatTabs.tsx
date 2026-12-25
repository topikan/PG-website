"use client";

import type { Format } from "@/data/works";
import { formatName } from "@/lib/format";
import { IconHeadphones, IconImage, IconPlay, IconText } from "../Icons";

export const formatIcon = (f: Format, size = 16) =>
  f === "audio" ? <IconHeadphones size={size} /> : f === "text" ? <IconText size={size} /> : f === "image" ? <IconImage size={size} /> : <IconPlay size={size - 2} />;

// Переключатель формата: Аудио / Текст / Видео
export default function FormatTabs({
  formats,
  value,
  onChange,
  labels,
  always = false,
}: {
  formats: Format[];
  value: Format;
  onChange: (f: Format) => void;
  labels?: Partial<Record<Format, string>>;
  always?: boolean; // показывать и одну версию (на странице книги автор хочет видеть кнопку всегда)
}) {
  if (formats.length < (always ? 1 : 2)) return null;
  return (
    <div className="ftabs" role="tablist" aria-label="Формат">
      {formats.map((f) => (
        <button
          key={f}
          role="tab"
          aria-selected={value === f}
          className={`ftabs__tab ${value === f ? "is-active" : ""}`}
          onClick={() => onChange(f)}
        >
          {formatIcon(f)} {labels?.[f] || formatName[f]}
        </button>
      ))}
    </div>
  );
}
