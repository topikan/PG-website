"use client";

/*
  Лайки книг: только лайки, без дизлайков. Ставят зарегистрированные (с подтверждённой почтой) на странице книги;
  число видят все — под обложками. Чем больше лайков, тем книга ближе к началу каталога («По популярности»).
  Числа и «мои лайки» — с сервера; один лайк на аккаунт.
*/
import { useEffect, useState } from "react";
import { api } from "./api";

const EVT = "pg-likes";
let counts: Record<string, number> = {};
let mine: string[] = [];
let loaded = false;

const emit = () => window.dispatchEvent(new Event(EVT));

function loadCounts() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  api<Record<string, number>>("likes/").then((r) => {
    if (r.ok && r.data && typeof r.data === "object") {
      counts = Object.fromEntries(Object.entries(r.data).filter(([, n]) => Number.isFinite(n))) as Record<string, number>;
      emit();
    }
  });
}

// свои лайки приходят вместе с аккаунтом (RoleProvider)
export function setMyLikes(list: string[]) {
  mine = list;
  emit();
}

export const myLikes = () => mine;
// второй аргумент оставлен для совместимости
export const likeCount = (slug: string, _m?: string[]) => (void _m, counts[slug] || 0);

export async function toggleLike(slug: string): Promise<string | null> {
  const on = !mine.includes(slug);
  const prevMine = mine;
  const prevN = counts[slug] || 0;
  mine = on ? [...mine, slug] : mine.filter((s) => s !== slug);
  counts = { ...counts, [slug]: Math.max(0, prevN + (on ? 1 : -1)) };
  emit();
  const r = await api<{ count: number }>("likes/", "POST", { slug, on });
  if (!r.ok) {
    mine = prevMine;
    counts = { ...counts, [slug]: prevN };
    emit();
    return r.data.error || "Не удалось поставить лайк";
  }
  counts = { ...counts, [slug]: r.data.count };
  emit();
  return null;
}

// 1520 → «1,5 тыс.» — чтобы метка на обложке оставалась маленькой
export const likeText = (n: number) =>
  n < 1000
    ? String(n)
    : n < 1_000_000
      ? `${(n / 1000).toFixed(n < 10_000 ? 1 : 0).replace(".", ",").replace(",0", "")} тыс.`
      : `${(n / 1_000_000).toFixed(1).replace(".", ",").replace(",0", "")} млн`;

export function useLikesVersion() {
  const [v, setV] = useState(0);
  useEffect(() => {
    loadCounts();
    const on = () => setV((x) => x + 1);
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  return v;
}
