"use client";

/*
  Баннеры сайта (в прототипе — в этом браузере, на сервере — в базе):
  - автоматические слайды: новая книга или глава сама попадает в слайдер на N дней;
  - свои слайды и рекламные баннеры на главной — автор добавляет, меняет, выключает в админке.
*/
import { useEffect, useState } from "react";
import { slides as builtInSlides, chName, type Work } from "@/data/works";
import { banners as builtInAds, oldAdTexts } from "@/data/banners";
import { isHydrated } from "./overrides";
import { isMedia, storeGet, storePut } from "./store";
import { cleanPos, parsePos, POS0, type Pos } from "./framing";
export { cleanPos, parsePos, posStyle, POS0, type Pos } from "./framing";

export type Slide = {
  id: string;
  kicker: string; // «Новая книга»
  title: string;
  text?: string;
  slug?: string; // произведение: ссылка и картинка из обложки
  href?: string; // или своя ссылка
  image?: string; // своя картинка (из админки)
  pos?: Pos; // кадр своей картинки
  off?: boolean;
  auto?: boolean;
};

export type Ad = {
  id: string;
  title: string;
  kicker?: string;
  text: string;
  cta: string;
  href: string;
  image?: string;
  pos?: Pos;
  avatar?: string;
  off?: boolean;
};

// coverPos — кадр обложки книги в баннере (для новинок и слайдов без своей картинки)
export type BannerState = {
  slides: Slide[];
  ads: Ad[];
  autoOff: string[];
  autoDays: number;
  coverPos: Record<string, Pos>;
};

// Кадр для слайда: своя картинка — свой кадр; обложка — кадр книги из админки, иначе заданный в данных
// картинки из админки — только загруженные (data:image), никаких чужих адресов
const okImage = (v: unknown) =>
  isMedia(v) ||
  (typeof v === "string" &&
    /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(v))
    ? (v as string)
    : undefined;

export function slidePos(
  s: Slide,
  work: Work | undefined,
  b: BannerState,
): Pos {
  if (s.image) return s.pos || POS0;
  return (
    (s.slug && b.coverPos[s.slug]) ||
    parsePos(work?.bannerPos) || { x: 50, y: 52, z: 1 }
  );
}

const KEY = "pg-banners";
const EVT = "pg-banners";
const DAY = 86400000;

export function defaultBanners(): BannerState {
  return {
    slides: builtInSlides.map((s) => ({
      id: `s-${s.slug}`,
      kicker: s.kicker,
      title: s.title,
      text: s.text || undefined,
      slug: s.slug,
    })),
    ads: builtInAds.map((a) => ({
      id: a.id,
      title: a.title,
      kicker: a.kicker,
      text: a.text,
      cta: a.cta,
      href: a.href,
      avatar: a.avatar,
      off: a.hidden,
    })),
    autoOff: [],
    autoDays: 30,
    coverPos: {},
  };
}

export function loadBanners(): BannerState {
  if (typeof window === "undefined" || !isHydrated()) return defaultBanners();
  try {
    const v = storeGet<BannerState>("banners");
    // баннер разработчика убран совсем — даже если остался в старых настройках браузера
    if (v && Array.isArray(v.slides) && Array.isArray(v.ads)) {
      const coverPos: Record<string, Pos> = {};
      if (v.coverPos && typeof v.coverPos === "object")
        for (const [k, p] of Object.entries(v.coverPos)) {
          const c = cleanPos(p as Pos);
          if (c) coverPos[k] = c;
        }
      return {
        ...defaultBanners(),
        ...v,
        coverPos,
        autoOff: Array.isArray(v.autoOff) ? v.autoOff : [],
        autoDays: Math.min(365, Math.max(1, Number(v.autoDays) || 30)),
        slides: v.slides.map((s: Slide) => ({
          ...s,
          image: okImage(s.image),
          pos: cleanPos(s.pos),
        })),
        ads: v.ads
          .filter((a: Ad) => a.id !== "dev")
          .map((a: Ad) => {
            const base = builtInAds.find((x) => x.id === a.id);
            // встроенный баннер, который автор не правил, получает новые тексты; картинка-аватарка — всегда из данных
            const fresh =
              base && oldAdTexts[a.id]?.includes(a.text)
                ? {
                    title: base.title,
                    kicker: base.kicker,
                    text: base.text,
                    href: base.href,
                  }
                : {};
            // ссылка встроенного баннера появилась позже — подставляем, если в настройках она пустая
            if (base?.href && !a.href) a = { ...a, href: base.href };
            return {
              ...a,
              ...fresh,
              avatar: okImage(a.avatar) || base?.avatar,
              image: okImage(a.image),
              pos: cleanPos(a.pos),
            };
          }),
      };
    }
  } catch {}
  return defaultBanners();
}

export function saveBanners(b: BannerState) {
  void storePut("banners", b);
  window.dispatchEvent(new Event(EVT));
}

const newWord: Record<string, string> = {
  глава: "Новая глава",
  рассказ: "Новый рассказ",
  эпизод: "Новый эпизод",
  серия: "Новая серия",
  запись: "Новая запись",
};

// Автоматические слайды: всё, что добавлено за последние N дней, — новые сверху
export function autoSlides(works: Work[], b: BannerState): Slide[] {
  const since = Date.now() - b.autoDays * DAY;
  const out: (Slide & { t: number })[] = [];
  for (const w of works) {
    if (w.draft) continue;
    const name = `${w.title}${w.part ? `. ${w.part}` : ""}`;
    if (w.addedAt && w.addedAt > since) {
      out.push({
        id: `auto-book-${w.slug}`,
        kicker: "Новая книга",
        title: name,
        slug: w.slug,
        auto: true,
        t: w.addedAt,
      });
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
  const manual = b.slides.filter(
    (s) =>
      !s.off && (!s.slug || works.some((w) => w.slug === s.slug && !w.draft)),
  );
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
