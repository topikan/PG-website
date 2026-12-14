"use client";

/*
  Каталог произведений, который автор правит в админке.
  Пока нет сервера: правки хранятся в этом браузере (pg-catalog) и полностью заменяют
  встроенный список из data/works.ts. «Сбросить» в админке возвращает встроенный.
  На сервере каталог будет в базе, а сайт — читать его оттуда.
*/
import { useEffect, useState } from "react";
import { works as builtIn, type Chapter, type Work } from "@/data/works";
import { isHydrated } from "./overrides";

const KEY = "pg-catalog";
const EVT = "pg-catalog";

function read(): Work[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    if (Array.isArray(v) && v.every((w) => w && typeof w.slug === "string" && typeof w.title === "string")) return v;
  } catch {}
  return null;
}

// все произведения, включая черновики (для админки)
export function allWorks(): Work[] {
  if (typeof window === "undefined" || !isHydrated()) return builtIn;
  return read() || builtIn;
}

// что видно на сайте: без черновиков
export function catalog(): Work[] {
  return allWorks().filter((w) => !w.draft);
}

export function findWork(slug: string): Work | undefined {
  return allWorks().find((w) => w.slug === slug);
}
export const findChapter = (w: Work, slug: string): Chapter | undefined => w.chapters?.find((c) => c.slug === slug);

export function saveCatalog(list: Work[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch (e) {
    // обложки и тексты большие — браузер может не вместить; на сервере такого не будет
    alert("Не хватает места в браузере для сохранения. Уменьшите обложку или текст главы.");
    throw e;
  }
  window.dispatchEvent(new Event(EVT));
}

export function resetCatalog() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
  window.dispatchEvent(new Event(EVT));
}

export const isCustomCatalog = () => typeof window !== "undefined" && !!localStorage.getItem(KEY);

// хук: перерисовать компонент, когда каталог поменяли
export function useCatalogVersion(ready: boolean) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const on = () => setV((x) => x + 1);
    window.addEventListener(EVT, on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener(EVT, on);
      window.removeEventListener("storage", on);
    };
  }, []);
  return `${ready}-${v}`;
}

// обложка: встроенная (/covers/имя → -600.webp / -1200.webp) или загруженная в админке (картинка целиком)
export const isDataCover = (c?: string) => !!c && c.startsWith("data:image/");
