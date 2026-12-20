"use client";

/*
  Магазин: товары и контакты представителя (Алисы).
  Оплаты и заявок на сайте нет — покупатель пишет Алисе напрямую (так решил автор).
  В прототипе всё хранится в этом браузере, на сервере — в базе.
*/
import { useEffect, useState } from "react";
import { defaultProducts, type Product } from "@/data/shop";
import { asset } from "./asset";
import { isHydrated } from "./overrides";
import { isUploaded, mediaSrc, storeGet, storePut } from "./store";

export type { Product } from "@/data/shop";
export { defaultProducts };

const PKEY = "pg-shop";
const CKEY = "pg-shop-contacts";
const EVT = "pg-shop";

// Контакты Алисы — их вписывают в админке (вкладка «Магазин»)
export type ShopContacts = {
  name: string;
  email: string;
  tg: string;
  vk: string;
};
// Личные страницы Алисы — прислал автор (16.12.2026)
export const contacts0: ShopContacts = {
  name: "Алиса",
  email: "",
  tg: "VD_PG",
  vk: "id200011551492",
};

const SLUG = /^[a-z0-9-]{1,60}$/;
const okImg = (s: unknown) =>
  typeof s === "string" &&
  (isUploaded(s) || /^\/(covers|goods)\/[a-z0-9-]+$/.test(s));

function clean(p: Product): Product | null {
  if (
    !p ||
    typeof p.slug !== "string" ||
    !SLUG.test(p.slug) ||
    typeof p.title !== "string"
  )
    return null;
  return {
    slug: p.slug,
    title: p.title.slice(0, 120),
    // подраздел — из «Разделов магазина» в админке; если его удалили, товар не показывается, пока не выбрать другой
    cat: typeof p.cat === "string" && SLUG.test(p.cat) ? p.cat : "numbered",
    price: Math.max(0, Math.min(100_000, Math.round((Number(p.price) || 0) * 100) / 100)),
    edition: typeof p.edition === "string" && p.edition.trim() ? p.edition.trim().slice(0, 60) : undefined,
    text: String(p.text || "").slice(0, 4000),
    images: Array.isArray(p.images) ? p.images.filter(okImg).slice(0, 10) : [],
    work: typeof p.work === "string" && SLUG.test(p.work) ? p.work : undefined,
    off: !!p.off,
    orderLabel: typeof p.orderLabel === "string" && p.orderLabel.trim() ? p.orderLabel.trim().slice(0, 40) : undefined,
    priceNote: typeof p.priceNote === "string" ? p.priceNote.trim().slice(0, 200) : undefined,
    priceLabel: typeof p.priceLabel === "string" && p.priceLabel.trim() ? p.priceLabel.trim().slice(0, 120) : undefined,
    addedAt: Number(p.addedAt) > 0 ? Number(p.addedAt) : undefined,
    buy: typeof p.buy === "string" && BUY_OK.test(p.buy.trim()) ? p.buy.trim() : undefined,
    buyLabel: typeof p.buyLabel === "string" && p.buyLabel.trim() ? p.buyLabel.trim().slice(0, 40) : undefined,
  };
}

// ссылка «Купить» — только https, без пробелов и кавычек
export const BUY_OK = /^https:\/\/[^\s"'<>]{3,800}$/;

export function loadProducts(): Product[] {
  if (typeof window === "undefined" || !isHydrated()) return defaultProducts();
  try {
    const v = storeGet<Product[]>("shop");
    // старый формат прототипа (до разделов) пропускаем — начинаем с товаров автора
    if (Array.isArray(v) && v.every((x) => x && typeof x.cat === "string"))
      return v.map(clean).filter((x): x is Product => !!x);
  } catch {}
  return defaultProducts();
}

export function saveProducts(list: Product[]) {
  void storePut("shop", list);
}

export const findProduct = (slug: string) =>
  loadProducts().find((p) => p.slug === slug);

const s = (v: unknown, n: number) =>
  typeof v === "string" ? v.trim().slice(0, n) : "";

export function loadContacts(): ShopContacts {
  if (typeof window === "undefined") return contacts0;
  try {
    const v = storeGet<ShopContacts>("shopContacts");
    if (v && typeof v === "object")
      return {
        name: s(v.name, 40) || "Алиса",
        email: s(v.email, 120),
        tg: s(v.tg, 64) || contacts0.tg,
        vk: s(v.vk, 120) || contacts0.vk,
      };
  } catch {}
  return contacts0;
}

export function saveContacts(c: ShopContacts) {
  void storePut("shopContacts", c);
}

// Ссылки для связи — собираются только из проверенных частей (почта, ник, адрес ВК)
export function contactLinks(c: ShopContacts, product: string) {
  const msg = `Здравствуйте, ${c.name}! Хочу заказать: ${product}.`;
  const email = /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(c.email)
    ? c.email
    : "";
  const tg =
    c.tg
      .replace(/^@|^(https?:\/\/)?t\.me\//i, "")
      .match(/^[a-z0-9_]{4,32}$/i)?.[0] || "";
  const vk =
    c.vk
      .replace(/^(https?:\/\/)?(m\.)?vk\.(com|ru)\//i, "")
      .replace(/^@/, "")
      .match(/^[a-z0-9_.]{2,64}$/i)?.[0] || "";
  return {
    msg,
    email: email
      ? `mailto:${email}?subject=${encodeURIComponent(`Заказ: ${product}`)}&body=${encodeURIComponent(msg)}`
      : "",
    emailText: email,
    tg: tg ? `https://t.me/${tg}` : "",
    tgText: tg ? `@${tg}` : "",
    vk: vk ? `https://vk.me/${vk}` : "",
    vkText: vk ? `vk.ru/${vk}` : "",
  };
}

// Адрес картинки товара нужного размера
export function goodsSrc(src: string, big = false): string {
  if (src.startsWith("/goods/"))
    return asset(`${src}-${big ? 1400 : 600}.webp`);
  if (src.startsWith("/covers/"))
    return asset(`${src}-${big ? 1200 : 600}.webp`);
  return mediaSrc(src);
}

// цены магазина — в долларах, оплата по курсу на момент предоплаты (решение автора)
// как у автора: «45 $ (по курсу на момент предоплаты)», дробные — через точку: «3.5 $»
export const usdText = (n: number) => `${Math.round(n * 100) / 100} $`;
export const priceText = (n: number) => (n ? usdText(n) : "Цена уточняется");
// цена товара: свои слова из админки или сумма
export const productPrice = (p: { price: number; priceLabel?: string }) => p.priceLabel || priceText(p.price);
export const hasNumPrice = (p: { price: number; priceLabel?: string }) => !p.priceLabel && p.price > 0;
export const PRICE_NOTE = "(по курсу на момент предоплаты)";
export const priceNote = (p: { price: number; priceLabel?: string; priceNote?: string }) => (typeof p.priceNote === "string" ? p.priceNote : hasNumPrice(p) ? PRICE_NOTE : "");

export function useShopVersion() {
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
