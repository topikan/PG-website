"use client";

/*
  «Что нового на сайте» (просьба автора, 16.12.2026).
  Сравниваем, что есть на сайте сейчас, с тем, что читатель уже видел:
  - точка на вкладке «Произведения», если вышла новая книга или глава (серия, рассказ, версия);
  - метка «Новое» на обложке такой книги — пропадает, когда читатель откроет книгу;
  - точка на вкладке «Новости», пока новые записи не просмотрены;
  - точка на вкладке «Благодарности», если там появился новый человек;
  - число новинок на значке приложения (если сайт установлен и браузер это умеет).
  Первый заход — всё считается просмотренным. Письма и push-уведомления присылает сервер.
*/
import { useEffect, useState } from "react";
import { catalog } from "./catalog";
import { loadNews } from "./news";
import { isSoon } from "./access";
import { isHydrated } from "./overrides";
import type { Work } from "@/data/works";
import { siteThanks } from "./site";
import { loadProducts } from "./shop";

const KEY = "pg-seen";
const EVT = "pg-seen";

// всё вышедшее в книге: сама книга, каждая глава и каждая её версия (текст / аудио / видео)
function workKeys(w: Work): string[] {
  const out = [`w:${w.slug}`];
  for (const c of w.chapters || [])
    for (const f of c.formats)
      if (!isSoon(c, f)) out.push(`c:${w.slug}/${c.slug}/${f}`);
  return out;
}

type Seen = { keys: string[] };

function read(): Seen | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    if (v && Array.isArray(v.keys))
      return { keys: v.keys.filter((k: unknown) => typeof k === "string") };
  } catch {}
  return null;
}
function write(s: Seen) {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ keys: Array.from(new Set(s.keys)).slice(-5000) }),
    );
  } catch {}
  window.dispatchEvent(new Event(EVT));
}

function current() {
  const works = catalog().filter((w) => !w.draft);
  return {
    works: works.map((w) => ({ slug: w.slug, keys: workKeys(w) })),
    news: loadNews().map((p) => `n:${p.id}`),
    thanks: siteThanks().helpers.map((h) => `t:${h.name.trim().toLowerCase()}`),
    // магазин: каждый товар на витрине (точка пропадает, когда товар открыли)
    shop: loadProducts()
      .filter((p) => !p.off)
      .map((p) => `s:${p.slug}`),
  };
}

export type Updates = { works: string[]; news: number; thanks: number; shop: string[]; total: number };
const none: Updates = { works: [], news: 0, thanks: 0, shop: [], total: 0 };

export function getUpdates(): Updates {
  if (typeof window === "undefined" || !isHydrated()) return none;
  const now = current();
  let seen = read();
  if (!seen) {
    // первый визит: всё, что уже есть, — не новое
    seen = { keys: [...now.works.flatMap((w) => w.keys), ...now.news, ...now.thanks, "t-init", ...now.shop, "s-init"] };
    write(seen);
    return none;
  }
  if (!seen.keys.includes("t-init")) {
    // благодарности стали отмечаться позже — у тех, кто уже был на сайте, нынешние не считаются новыми
    seen = { keys: [...seen.keys, ...now.thanks, "t-init"] };
    write(seen);
  }
  if (!seen.keys.includes("s-init")) {
    // товары стали отмечаться позже — у тех, кто уже был на сайте, нынешние не считаются новыми
    seen = { keys: [...seen.keys, ...now.shop, "s-init"] };
    write(seen);
  }
  const s = new Set(seen.keys);
  const works = now.works
    .filter((w) => w.keys.some((k) => !s.has(k)))
    .map((w) => w.slug);
  const news = now.news.filter((k) => !s.has(k)).length;
  const thanks = now.thanks.filter((k) => !s.has(k)).length;
  const shop = now.shop.filter((k) => !s.has(k)).map((k) => k.slice(2));
  return { works, news, thanks, shop, total: works.length + news + thanks + shop.length };
}

export function markWorkSeen(slug: string) {
  const w = catalog().find((x) => x.slug === slug);
  const seen = read();
  if (!w || !seen) return;
  const add = workKeys(w).filter((k) => !seen.keys.includes(k));
  if (add.length) write({ keys: [...seen.keys, ...add] });
}

export function markNewsSeen() {
  const seen = read();
  if (!seen) return;
  const add = current().news.filter((k) => !seen.keys.includes(k));
  if (add.length) write({ keys: [...seen.keys, ...add] });
}

export function markProductSeen(slug: string) {
  const seen = read();
  if (!seen || seen.keys.includes(`s:${slug}`)) return;
  write({ keys: [...seen.keys, `s:${slug}`] });
}

export function markThanksSeen() {
  const seen = read();
  if (!seen) return;
  const add = current().thanks.filter((k) => !seen.keys.includes(k));
  if (add.length) write({ keys: [...seen.keys, ...add] });
}

// хук: пересчитать при изменениях каталога, новостей и просмотров (в т.ч. в соседней вкладке)
export function useUpdates(ready: boolean): Updates {
  const [u, setU] = useState<Updates>(none);
  useEffect(() => {
    if (!ready) return;
    const on = () => setU(getUpdates());
    on();
    const evts = [EVT, "pg-catalog", "pg-news", "pg-site", "pg-shop", "storage"];
    evts.forEach((e) => window.addEventListener(e, on));
    return () => evts.forEach((e) => window.removeEventListener(e, on));
  }, [ready]);
  // число новинок на значке установленного приложения
  useEffect(() => {
    const nav = navigator as Navigator & {
      setAppBadge?: (n?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    try {
      if (u.total > 0) nav.setAppBadge?.(u.total)?.catch(() => {});
      else nav.clearAppBadge?.()?.catch(() => {});
    } catch {}
  }, [u.total]);
  return u;
}
