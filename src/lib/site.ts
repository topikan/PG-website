"use client";

/*
  Тексты страниц, ссылки, благодарности, разделы магазина и цена подписки — из админки.
  Пока автор ничего не менял (или поле пустое/испорчено) — встроенные значения из src/data.
  До первой отрисовки в браузере читаем только встроенные — чтобы страница совпала с заготовленной.
*/
import { useEffect, useState } from "react";
import { links0, LINK_ICONS, pages0, thanks0, type Helper, type LinkItem, type Links, type Pages, type QA, type Sec, type Thanks } from "@/data/pages";
import { allText, sections as sections0, shopIntro, subs as subs0, type Section, type Sub } from "@/data/shop";
import { useAccount } from "@/components/RoleProvider";
import { isHydrated } from "./overrides";
import { isUploaded, storeGet, storePut } from "./store";

const str = (v: unknown, max: number, d = "") => (typeof v === "string" ? v.slice(0, max) : d);
const arr = <T,>(v: unknown, f: (x: unknown, i: number) => T | null, max: number): T[] | null =>
  Array.isArray(v) ? v.slice(0, max).map(f).filter((x): x is T => x !== null) : null;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const read = <T,>(k: "pages" | "links" | "thanks" | "shopInfo"): Record<string, unknown> | null => {
  if (typeof window === "undefined" || !isHydrated()) return null;
  const v = storeGet<T>(k);
  return v && typeof v === "object" ? obj(v) : null;
};
const okImg = (s: unknown) => typeof s === "string" && (isUploaded(s) || /^\/brand\/[a-z0-9-]+\.webp$/.test(s));

const cleanSec = (x: unknown): Sec | null => {
  const o = obj(x);
  const h = str(o.h, 200).trim();
  const body = str(o.body, 50_000).trim();
  if (!h && !body) return null;
  return { h, body, accent: o.accent === true || undefined };
};
const cleanQA = (x: unknown, i: number): QA | null => {
  const o = obj(x);
  const q = str(o.q, 300).trim();
  if (!q) return null;
  const id = typeof o.id === "string" && /^[a-z0-9-]{1,40}$/.test(o.id) ? o.id : `q${i + 1}`;
  return { id, q, a: str(o.a, 20_000).trim() };
};

// ---- Тексты страниц ----
export function sitePages(): Pages {
  const v = read<Pages>("pages");
  if (!v) return pages0;
  const a = obj(v.about), d = pages0.about;
  const s = obj(v.sub), c = obj(v.contacts);
  const legal = (x: unknown, def: Pages["privacy"]) => {
    const o = obj(x);
    return { updated: str(o.updated, 40, def.updated), secs: arr(o.secs, cleanSec, 60) ?? def.secs };
  };
  const has = (o: Record<string, unknown>, k: string) => typeof o[k] === "string";
  return {
    about: {
      photo: a.photo === "" ? "" : okImg(a.photo) ? (a.photo as string) : d.photo,
      title: has(a, "title") ? str(a.title, 120) : d.title,
      lead: has(a, "lead") ? str(a.lead, 20_000) : d.lead,
      sections: arr(a.sections, cleanSec, 40) ?? d.sections,
      tip: has(a, "tip") ? str(a.tip, 300) : d.tip,
      bye: has(a, "bye") ? str(a.bye, 500) : d.bye,
      channelsTitle: has(a, "channelsTitle") ? str(a.channelsTitle, 120) : d.channelsTitle,
    },
    faq: arr(v.faq, cleanQA, 200) ?? pages0.faq,
    sub: {
      title: has(s, "title") ? str(s.title, 120) : pages0.sub.title,
      perks: arr(s.perks, (x) => (typeof x === "string" && x.trim() ? x.trim().slice(0, 300) : null), 12) ?? pages0.sub.perks,
      faq: arr(s.faq, cleanQA, 60) ?? pages0.sub.faq,
      home: has(s, "home") ? str(s.home, 400) : pages0.sub.home,
    },
    pay: (() => {
      const y = obj(v.pay);
      const d = pages0.pay;
      const out = { ...d };
      for (const k of Object.keys(d) as (keyof typeof d)[]) if (has(y, k)) out[k] = str(y[k], 6000);
      return out;
    })(),
    contacts: {
      lead: has(c, "lead") ? str(c.lead, 4000) : pages0.contacts.lead,
      donateTitle: has(c, "donateTitle") ? str(c.donateTitle, 120) : pages0.contacts.donateTitle,
      donateLead: has(c, "donateLead") ? str(c.donateLead, 2000) : pages0.contacts.donateLead,
    },
    mail: (() => {
      const m = obj(v.mail), d0 = pages0.mail;
      return { subject: has(m, "subject") ? str(m.subject, 200) : d0.subject, title: has(m, "title") ? str(m.title, 200) : d0.title, text: has(m, "text") ? str(m.text, 8000) : d0.text };
    })(),
    privacy: legal(v.privacy, pages0.privacy),
    terms: legal(v.terms, pages0.terms),
  };
}

// ---- Ссылки ----
const SAFE_HREF = /^(https:\/\/[^\s"'<>]{3,800}|mailto:[^\s@"'<>]{1,64}@[^\s"'<>]{3,200})$/;
const cleanLink = (x: unknown, i: number): LinkItem | null => {
  const o = obj(x);
  const href = str(o.href, 1000).trim();
  if (!SAFE_HREF.test(href)) return null;
  const icon = (LINK_ICONS as readonly string[]).includes(o.icon as string) ? (o.icon as LinkItem["icon"]) : "site";
  return {
    id: typeof o.id === "string" && /^[A-Za-z0-9-]{1,40}$/.test(o.id) ? o.id : `l${i}`,
    icon,
    name: str(o.name, 80).trim(),
    handle: str(o.handle, 120).trim(),
    href,
    text: str(o.text, 200).trim(),
    off: o.off === true || undefined,
    footer: o.footer === true || undefined,
  };
};
const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[^\s@<>"]{2,24}$/;

// все ссылки (вместе с выключенными) — для админки
export function siteLinksAll(): Links {
  const v = read<Links>("links");
  if (!v) return links0;
  return {
    email: typeof v.email === "string" && (v.email === "" || EMAIL.test(v.email)) ? v.email : links0.email,
    emailText: typeof v.emailText === "string" ? str(v.emailText, 200) : links0.emailText,
    personal: arr(v.personal, cleanLink, 40) ?? links0.personal,
    channels: arr(v.channels, cleanLink, 40) ?? links0.channels,
    donate: arr(v.donate, cleanLink, 40) ?? links0.donate,
  };
}
// для сайта — без выключенных
export function siteLinks(): Links {
  const l = siteLinksAll();
  const on = (x: LinkItem[]) => x.filter((i) => !i.off);
  return { ...l, personal: on(l.personal), channels: on(l.channels), donate: on(l.donate) };
}
export const footerLinks = () => {
  const l = siteLinks();
  return [...l.personal, ...l.channels, ...l.donate].filter((x) => x.footer);
};

// ---- Благодарности ----
export function siteThanks(): Thanks {
  const v = read<Thanks>("thanks");
  if (!v) return thanks0;
  return {
    lead: str(v.lead, 4000),
    helpers:
      arr(
        v.helpers,
        (x): Helper | null => {
          const o = obj(x);
          const name = str(o.name, 120).trim();
          if (!name) return null;
          const id = typeof o.id === "string" && /^[a-z0-9]{6,16}$/.test(o.id) ? o.id : undefined;
          return { id, name, role: str(o.role, 200).trim(), text: str(o.text, 4000).trim(), photo: okImg(o.photo) ? (o.photo as string) : undefined };
        },
        1000,
      ) ?? [],
    patronsTitle: typeof v.patronsTitle === "string" ? str(v.patronsTitle, 120) : thanks0.patronsTitle,
    patronsText: typeof v.patronsText === "string" ? str(v.patronsText, 8000) : "",
    patrons: arr(v.patrons, (x) => (typeof x === "string" && x.trim() ? x.trim().slice(0, 100) : null), 10000) ?? [],
  };
}

// ---- Магазин: вступление и разделы ----
export type ShopInfo = { intro: string; allText: string; sections: Section[]; subs: Sub[] };
export const shopInfo0: ShopInfo = {
  intro: shopIntro.map((t, i) => (i === 1 ? `**${t}**` : t)).join("\n\n"),
  allText,
  sections: sections0,
  subs: subs0,
};
const paras = (v: unknown): string[] | null =>
  typeof v === "string" ? v.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean).slice(0, 30) : Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 30) : null;
export function siteShop(): ShopInfo {
  const v = read<ShopInfo>("shopInfo");
  if (!v) return shopInfo0;
  const sections = arr(
    v.sections,
    (x): Section | null => {
      const o = obj(x);
      if (typeof o.id !== "string" || !/^[a-z0-9-]{1,80}$/.test(o.id) || !str(o.title, 120).trim()) return null;
      return { id: o.id, title: str(o.title, 120).trim(), text: paras(o.text) ?? [] };
    },
    30,
  );
  const secs = sections && sections.length ? sections : shopInfo0.sections;
  const subs =
    arr(
      v.subs,
      (x): Sub | null => {
        const o = obj(x);
        if (typeof o.id !== "string" || !/^[a-z0-9-]{1,80}$/.test(o.id) || !str(o.title, 120).trim()) return null;
        if (typeof o.section !== "string" || !secs.some((s) => s.id === o.section)) return null;
        const soon = str(o.soon, 400).trim();
        return { id: o.id, section: o.section, title: str(o.title, 120).trim(), text: paras(o.text) ?? [], soon: soon || undefined };
      },
      100,
    ) ?? shopInfo0.subs;
  return {
    intro: typeof v.intro === "string" ? str(v.intro, 20_000) : shopInfo0.intro,
    allText: typeof v.allText === "string" ? str(v.allText, 400) : shopInfo0.allText,
    sections: secs,
    subs: subs.length ? subs : shopInfo0.subs,
  };
}

// ---- Цена подписки ----
export const num = (s: unknown) => {
  const n = Number(String(s ?? "").replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 && n < 1_000_000 ? Math.round(n * 100) / 100 : 0;
};
export const USD0 = { month: 3, year: 30 };
export function prices(): { month: number; year: number } {
  if (typeof window === "undefined" || !isHydrated()) return USD0;
  const s = obj(storeGet("settings"));
  return { month: num(s.usdMonth) || USD0.month, year: num(s.usdYear) || USD0.year };
}
export const usdText = (n: number) => `${n}$`;
// за сколько дней до конца подписки напоминать о продлении (настройка в админке, по умолчанию 5)
export const REMIND0 = 5;
export function remindDays(): number {
  if (typeof window === "undefined" || !isHydrated()) return REMIND0;
  const n = Math.round(num(obj(storeGet("settings")).remindDays));
  return n >= 1 && n <= 30 ? n : REMIND0;
}
export const daysWord = (n: number) => {
  const a = n % 10, b = n % 100;
  return `${n} ${a === 1 && b !== 11 ? "день" : a >= 2 && a <= 4 && (b < 12 || b > 14) ? "дня" : "дней"}`;
};
export const priceFor = (months: number) => (months === 12 ? prices().year : prices().month);
// {месяц} и {год} в текстах → цена
export const withPrices = (t: string) => {
  const p = prices();
  return t
    .replace(/\{месяц\}/g, usdText(p.month))
    .replace(/\{год\}/g, usdText(p.year))
    .replace(/\{дней\}/g, daysWord(remindDays()));
};

// ---- Сохранение из админки ----
export const savePages = (p: Pages) => storePut("pages", p);
export const saveLinks = (l: Links) => storePut("links", l);
export const saveThanks = (t: Thanks) => storePut("thanks", t);
export const saveShopInfo = (s: ShopInfo) => storePut("shopInfo", s);

// перерисовать, когда поменялись данные из админки
// (ready — данные с сервера загружены; до этого показываются встроенные)
export function useSiteVersion() {
  const { ready } = useAccount();
  const [v, setV] = useState(0);
  useEffect(() => {
    const on = () => setV((x) => x + 1);
    const evts = ["pg-site", "pg-settings", "pg-shop", "pg-catalog"];
    for (const e of evts) window.addEventListener(e, on);
    return () => {
      for (const e of evts) window.removeEventListener(e, on);
    };
  }, []);
  return `${ready}-${v}`;
}
