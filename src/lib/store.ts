"use client";

/*
  Данные из админки (каталог, баннеры, новости, магазин, настройки) — с сервера.
  Посетители получают публичную версию (/api/content), вошедший администратор — полную (/api/admin/content).
  Изменения из админки сразу показываются и отправляются на сервер; если сервер отказал — откатываются.
*/
const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

export type StoreKey =
  | "catalog"
  | "overrides"
  | "banners"
  | "news"
  | "shop"
  | "shopContacts"
  | "settings"
  | "pages"
  | "links"
  | "thanks"
  | "shopInfo";
const EVT: Record<StoreKey, string> = {
  catalog: "pg-catalog",
  overrides: "pg-catalog",
  banners: "pg-banners",
  news: "pg-news",
  shop: "pg-shop",
  shopContacts: "pg-shop",
  settings: "pg-settings",
  pages: "pg-site",
  links: "pg-site",
  thanks: "pg-site",
  shopInfo: "pg-shop",
};

let data: Partial<Record<StoreKey, unknown>> = {};

const emit = (k?: StoreKey) => {
  const evts = k ? [EVT[k]] : Array.from(new Set(Object.values(EVT)));
  for (const e of evts) window.dispatchEvent(new Event(e));
};

export function storeGet<T>(k: StoreKey): T | null {
  return (data[k] ?? null) as T | null;
}

export async function loadContent(admin = false): Promise<boolean> {
  try {
    const r = await fetch(
      `${base}/api/${admin ? "admin/content" : "content"}/`,
      { cache: "no-store", credentials: "same-origin" },
    );
    if (!r.ok) return false;
    const v = await r.json();
    if (v && typeof v === "object") data = v;
    emit();
    return true;
  } catch {
    return false;
  }
}

// Сохранить раздел (null — вернуть встроенные данные). Возвращает промис, чтобы админка могла показать «Сохранено».
export function storePut(k: StoreKey, value: unknown): Promise<boolean> {
  const prev = data[k];
  data[k] = value ?? null;
  emit(k);
  return fetch(`${base}/api/admin/content/${k}/`, {
    method: value === null ? "DELETE" : "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: value === null ? undefined : JSON.stringify(value),
  })
    .then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `ошибка ${r.status}`);
      if (value !== null) data[k] = j.value; // картинки заменены на адреса файлов
      emit(k);
      return true;
    })
    .catch((e: Error) => {
      data[k] = prev;
      emit(k);
      alert(`Не сохранилось: ${e.message}`);
      return false;
    });
}

// адрес картинки, загруженной в админку
export const isMedia = (s: unknown): s is string =>
  typeof s === "string" &&
  /^\/media\/img\/[a-f0-9]{32}\.(webp|jpg|png)$/.test(s);
export const isUploaded = (s: unknown): s is string =>
  isMedia(s) ||
  (typeof s === "string" && /^data:image\/(webp|jpeg|png);base64,/.test(s));
export const mediaSrc = (s: string) => (isMedia(s) ? `${base}${s}` : s);
