"use client";

/*
  Лайки книг (просьба автора, 16.12.2026): только лайки, без дизлайков.
  Ставят зарегистрированные пользователи на странице книги; число видят все — под обложками в каталоге.
  Чем больше лайков, тем книга ближе к началу каталога (порядок «По популярности»).
  В прототипе лайк хранится в этом браузере, число = лайки с сервера (пока 0) + свой.
  На сервере — таблица «кто какую книгу лайкнул», одна отметка на аккаунт.
*/
import { useEffect, useState } from "react";
import { isHydrated } from "./overrides";

const KEY = "pg-likes";
const EVT = "pg-likes";

// число лайков от остальных читателей — на сервере придёт из базы
const serverCounts: Record<string, number> = {};

export function myLikes(): string[] {
  if (typeof window === "undefined" || !isHydrated()) return [];
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v)
      ? v.filter((x) => typeof x === "string").slice(0, 500)
      : [];
  } catch {
    return [];
  }
}

export function toggleLike(slug: string) {
  const cur = myLikes();
  const next = cur.includes(slug)
    ? cur.filter((s) => s !== slug)
    : [...cur, slug];
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  window.dispatchEvent(new Event(EVT));
}

export const likeCount = (slug: string, mine = myLikes()) =>
  (serverCounts[slug] || 0) + (mine.includes(slug) ? 1 : 0);

// 1520 → «1,5 тыс.» — чтобы метка на обложке оставалась маленькой
export const likeText = (n: number) =>
  n < 1000
    ? String(n)
    : n < 1_000_000
      ? `${(n / 1000)
          .toFixed(n < 10_000 ? 1 : 0)
          .replace(".", ",")
          .replace(",0", "")} тыс.`
      : `${(n / 1_000_000).toFixed(1).replace(".", ",").replace(",0", "")} млн`;

export function useLikesVersion() {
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
  return v;
}
