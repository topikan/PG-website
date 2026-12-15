"use client";

/*
  Баннеры сайта (в прототипе — в этом браузере, на сервере — в базе):
  - автоматические слайды: новая книга или глава сама попадает в слайдер на N дней;
  - свои слайды и рекламные баннеры на главной — автор добавляет, меняет, выключает в админке.
*/
import { useEffect, useState } from "react";
import { slides as builtInSlides, chName, type Work } from "@/data/works";
import { banners as builtInAds } from "@/data/banners";
import { isHydrated } from "./overrides";

export type Slide = {
  id: string;
  kicker: string; // «Новая книга»
  title: string;
  text?: string;
  slug?: string; // произведение: ссылка и картинка из обложки
  href?: string; // или своя ссылка
  image?: string; // своя картинка (из админки)
  off?: boolean;
  auto?: boolean;
};

export type Ad = { id: string; title: string; text: string; cta: string; href: string; image?: string; off?: boolean };

export type BannerState = { slides: Slide[]; ads: Ad[]; autoOff: string[]; autoDays: number };

const KEY = "pg-banners";
const EVT = "pg-banners";
const DAY = 86400000;

export function defaultBanners(): BannerState {
  return {
    slides: builtInSlides.map((s) => ({ id: `s-${s.slug}`, kicker: s.kicker, title: s.title, text: s.text || undefined, slug: s.slug })),
    ads: builtInAds.map((a) => ({ id: a.id, title: a.title, text: a.text, cta: a.cta, href: a.href, off: a.hidden })),
    autoOff: [],
    autoDays: 30,
  };
}

export function loadBanners(): BannerState {
  if (typeof window === "undefined" || !isHydrated()) return defaultBanners();
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    // баннер разработчика убран совсем — даже если остался в старых настройках браузера
    if (v && Array.isArray(v.slides) && Array.isArray(v.ads)) return { ...defaultBanners(), ...v, ads: v.ads.filter((a: Ad) => a.id !== "dev") };
  } catch {}
  return defaultBanners();
}

export function saveBanners(b: BannerState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(b));
  } catch (e) {
    alert("Не хватает места в браузере для сохранения. Уменьшите картинку.");
    throw e;
  }
  window.dispatchEvent(new Event(EVT));
}

const newWord: Record<string, string> = { глава: "Новая глава", рассказ: "Новый рассказ", эпизод: "Новый эпизод", серия: "Новая серия" };

// Автоматические слайды: всё, что добавлено за последние N дней, — новые сверху
export function autoSlides(works: Work[], b: BannerState): Slide[] {
  const since = Date.now() - b.autoDays * DAY;
  const out: (Slide & { t: number })[] = [];
  for (const w of works) {
    if (w.draft) continue;
    const name = `${w.title}${w.part ? `. ${w.part}` : ""}`;
    if (w.addedAt && w.addedAt > since) {
      out.push({ id: `auto-book-${w.slug}`, kicker: "Новая книга", title: name, slug: w.slug, auto: true, t: w.addedAt });
      continue; // новая книга целиком — главы отдельно не объявляем
    }
    for (const c of w.chapters || [])
      if (c.addedAt && c.addedAt > since)
        out.push({
          id: `auto-ch-${w.slug}-${c.slug}`,
          kicker: newWord[w.unit || "глава"] || "Новинка",
          title: name,
          text: chName(c),
          slug: w.slug,
          auto: true,
          t: c.addedAt,
        });
  }
  return out.sort((a, b) => b.t - a.t);
}

// Что показать в слайдере сейчас
export function liveSlides(works: Work[], b: BannerState): Slide[] {
  const auto = autoSlides(works, b).filter((s) => !b.autoOff.includes(s.id));
  const manual = b.slides.filter((s) => !s.off && (!s.slug || works.some((w) => w.slug === s.slug && !w.draft)));
  return [...auto, ...manual];
}

export function useBannersVersion() {
  const [v, setV] = useState(0);
  useEffect(() => {
    const on = () => setV((x) => x + 1);
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  return v;
}
