"use client";

/*
  Магазин (в прототипе — в этом браузере, на сервере — в базе):
  товары (бумажные книги и мерч) и заявки на заказ. Оплаты на сайте нет:
  заявка приходит автору, он связывается с покупателем и договаривается об оплате и доставке.
*/
import { useEffect, useState } from "react";
import { isHydrated } from "./overrides";

export type { Kind, Stock, Product } from "@/data/shop";
import { defaultProducts, type Kind, type Product, type Stock } from "@/data/shop";
export { defaultProducts };

export type OrderStatus = "new" | "work" | "sent" | "done" | "cancel";
export type Order = {
  id: string;
  num: string;
  created: number;
  items: { slug: string; title: string; price: number; qty: number }[];
  name: string;
  contact: string;
  address: string;
  comment?: string;
  status: OrderStatus;
  userId?: string;
};

export const stockText: Record<Stock, string> = { in: "В наличии", preorder: "Предзаказ", out: "Нет в наличии" };
export const kindText: Record<Kind, string> = { book: "Бумажная книга", merch: "Мерч" };
export const statusText: Record<OrderStatus, string> = { new: "Новый", work: "В работе", sent: "Отправлен", done: "Выполнен", cancel: "Отменён" };

const PKEY = "pg-shop";
const OKEY = "pg-orders";
const EVT = "pg-shop";

const okImg = (s: unknown) => typeof s === "string" && (/^data:image\/(webp|jpeg|png);base64,/.test(s) || /^\/covers\/[a-z0-9-]+$/.test(s));
const SLUG = /^[a-z0-9-]{1,60}$/;

function cleanProduct(p: Product): Product | null {
  if (!p || typeof p.slug !== "string" || !SLUG.test(p.slug) || typeof p.title !== "string") return null;
  return {
    slug: p.slug,
    title: p.title.slice(0, 90),
    kind: p.kind === "merch" ? "merch" : "book",
    price: Math.max(0, Math.min(1_000_000, Math.round(Number(p.price) || 0))),
    text: String(p.text || "").slice(0, 2000),
    images: Array.isArray(p.images) ? p.images.filter(okImg).slice(0, 6) : [],
    work: typeof p.work === "string" && SLUG.test(p.work) ? p.work : undefined,
    stock: p.stock === "in" || p.stock === "out" ? p.stock : "preorder",
    off: !!p.off,
  };
}

export function loadProducts(): Product[] {
  if (typeof window === "undefined" || !isHydrated()) return defaultProducts();
  try {
    const v = JSON.parse(localStorage.getItem(PKEY) || "null");
    if (Array.isArray(v)) return v.map(cleanProduct).filter((x): x is Product => !!x);
  } catch {}
  return defaultProducts();
}

export function saveProducts(list: Product[]) {
  try {
    localStorage.setItem(PKEY, JSON.stringify(list));
  } catch (e) {
    alert("Не хватает места в браузере для сохранения. Уменьшите картинки.");
    throw e;
  }
  window.dispatchEvent(new Event(EVT));
}

export function findProduct(slug: string): Product | undefined {
  return loadProducts().find((p) => p.slug === slug);
}

const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

export function loadOrders(): Order[] {
  if (typeof window === "undefined") return [];
  try {
    const v = JSON.parse(localStorage.getItem(OKEY) || "null");
    if (Array.isArray(v))
      return v
        .filter((o) => o && typeof o.id === "string" && typeof o.created === "number" && Array.isArray(o.items))
        .map((o) => ({
          ...o,
          num: str(o.num, 20),
          name: str(o.name, 80),
          contact: str(o.contact, 120),
          address: str(o.address, 300),
          comment: str(o.comment, 1000) || undefined,
          status: (["new", "work", "sent", "done", "cancel"] as const).includes(o.status) ? o.status : "new",
          items: o.items.slice(0, 20).map((i: Order["items"][number]) => ({ slug: str(i.slug, 60), title: str(i.title, 90), price: Number(i.price) || 0, qty: Math.max(1, Math.min(99, Number(i.qty) || 1)) })),
        }))
        .sort((a, b) => b.created - a.created);
  } catch {}
  return [];
}

export function saveOrders(list: Order[]) {
  try {
    localStorage.setItem(OKEY, JSON.stringify(list));
  } catch {}
  window.dispatchEvent(new Event(EVT));
}

export function addOrder(o: Omit<Order, "id" | "num" | "created" | "status">): Order {
  const list = loadOrders();
  const order: Order = { ...o, id: Math.random().toString(36).slice(2, 10), num: `З-${1 + Math.max(1000, ...list.map((x) => Number(x.num.replace(/\D/g, "")) || 0))}`, created: Date.now(), status: "new" };
  saveOrders([order, ...list]);
  return order;
}

export const rub = (n: number) => `${n.toLocaleString("ru-RU")} ₽`;

export function useShopVersion() {
  const [v, setV] = useState(0);
  useEffect(() => {
    const on = () => setV((x) => x + 1);
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  return v;
}
