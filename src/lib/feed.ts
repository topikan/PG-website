"use client";

import { useEffect } from "react";

/*
  Лента новостей / благодарностей ↔ открытая запись.
  Открыли запись из ленты — запоминаем, какую. «Свернуть» на записи возвращает в ленту,
  и лента сама показывает эту карточку (запись «сворачивается» обратно в миниатюру).
*/
type Feed = "news" | "thanks";
const KEY = "pg-feed-from";

export function rememberFeed(feed: Feed, id: string) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ feed, id, t: Date.now() }));
  } catch {}
}

// открыли запись из ленты (а не по прямой ссылке)? — тогда «Свернуть» = шаг назад в истории
export function cameFromFeed(feed: Feed, id: string): boolean {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) || "null") as { feed: Feed; id: string } | null;
    return !!v && v.feed === feed && v.id === id;
  } catch {
    return false;
  }
}

// в ленте: если вернулись из записи — прокрутить к её карточке и подсветить
export function useFeedReturn(feed: Feed, ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    let v: { feed: Feed; id: string } | null = null;
    try {
      v = JSON.parse(sessionStorage.getItem(KEY) || "null");
      sessionStorage.removeItem(KEY);
    } catch {}
    if (!v || v.feed !== feed) return;
    const id = v.id;
    const t = window.setTimeout(() => {
      const el = document.querySelector(`[data-feed-id="${CSS.escape(id)}"]`) as HTMLElement | null;
      if (!el) return;
      el.scrollIntoView({ block: "center" });
      el.classList.add("is-back");
      window.setTimeout(() => el.classList.remove("is-back"), 1600);
    }, 60);
    return () => clearTimeout(t);
  }, [feed, ready]);
}
