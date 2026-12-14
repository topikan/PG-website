"use client";

import type { Format } from "@/data/works";
import { formatName } from "@/lib/format";
import { IconHeadphones, IconPlay, IconText } from "../Icons";

export const formatIcon = (f: Format, size = 16) =>
  f === "audio" ? <IconHeadphones size={size} /> : f === "text" ? <IconText size={size} /> : <IconPlay size={size - 2} />;

// Переключатель формата: Аудио / Текст / Видео
export default function FormatTabs({
  formats,
  value,
  onChange,
}: {
  formats: Format[];
  value: Format;
  onChange: (f: Format) => void;
}) {
  if (formats.length < 2) return null;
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
          {formatIcon(f)} {formatName[f]}
        </button>
      ))}
    </div>
  );
}
