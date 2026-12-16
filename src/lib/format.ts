"use client";

import { useEffect, useState } from "react";
import type { Format, Work } from "@/data/works";

export const formatOrder: Format[] = ["audio", "text", "video"];
export const formatName: Record<Format, string> = {
  audio: "Аудио",
  text: "Текст",
  video: "Видео",
};
export const formatStart: Record<Format, string> = {
  audio: "Слушать с начала",
  text: "Читать с начала",
  video: "Смотреть с начала",
};
export const formatVerb: Record<Format, string> = {
  audio: "Слушать",
  text: "Читать",
  video: "Смотреть",
};

// Все форматы, которые есть хотя бы в одной главе книги
export function workFormats(w: Work): Format[] {
  if (w.mixed) return ["audio"]; // аудио и видео одним списком
  const set = new Set<Format>();
  (w.chapters || []).forEach((c) => c.formats.forEach((f) => set.add(f)));
  // сначала — в том порядке, как задал автор для книги (например, «Текст, Аудио»), потом остальные
  return [
    ...w.formats.filter((f) => set.has(f)),
    ...formatOrder.filter((f) => set.has(f) && !w.formats.includes(f)),
  ];
}

// Выбранный формат: из адреса (?format=video), иначе последний выбранный человеком, иначе первый доступный
export function useFormat(available: Format[]): [Format, (f: Format) => void] {
  const [format, setFormatState] = useState<Format>(available[0] || "audio");

  useEffect(() => {
    let f: Format | null = null;
    try {
      const q = new URLSearchParams(window.location.search).get(
        "format",
      ) as Format | null;
      const saved = localStorage.getItem("pg-format") as Format | null;
      f =
        q && available.includes(q)
          ? q
          : saved && available.includes(saved)
            ? saved
            : null;
    } catch {}
    if (f) setFormatState(f);
    // кнопка «Смотреть с начала» вверху страницы переключает версию в списке
    const on = (e: Event) => {
      const v = (e as CustomEvent<Format>).detail;
      if (available.includes(v)) setFormatState(v);
    };
    window.addEventListener("pg-format", on);
    return () => window.removeEventListener("pg-format", on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [available.join()]);

  const setFormat = (f: Format) => {
    setFormatState(f);
    try {
      localStorage.setItem("pg-format", f);
      const url = new URL(window.location.href);
      url.searchParams.set("format", f);
      window.history.replaceState(null, "", url);
    } catch {}
  };
  return [format, setFormat];
}
