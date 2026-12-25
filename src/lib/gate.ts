"use client";

/*
  Нажали на закрытую главу → страница "Подписка". Запоминаем, откуда пришли,
  чтобы после оформления вернуть человека к той же книге.
*/
const KEY = "pg-sub-from";
export type SubFrom = { href: string; name: string };

export function rememberFrom(from: SubFrom) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(from));
  } catch {}
}
export function subFrom(): SubFrom | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) || "null");
    return v && typeof v.name === "string" && typeof v.href === "string" && /^\/book\/[a-z0-9-]+\/(a\/[a-z0-9-]+\/)?$/.test(v.href) ? v : null;
  } catch {
    return null;
  }
}
