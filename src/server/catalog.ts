import "server-only";
import { works as builtIn, type Chapter, type Format, type Work } from "@/data/works";
import { readKey } from "./content";

/*
  Каталог и доступ — на сервере. Повторяет правила lib/access.ts:
  guest — всем; user — после регистрации; sub — платным подписчикам; paper — только в бумажной книге.
  Сервер сам решает, кому отдавать текст главы (и потом — аудио/видео).
*/
export type Role = "guest" | "user" | "subscriber";
type Level = "guest" | "user" | "sub" | "paper";

export function catalogServer(): Work[] {
  const v = readKey("catalog");
  return Array.isArray(v) ? (v as Work[]) : builtIn;
}
export const findWorkServer = (slug: string) => catalogServer().find((w) => w.slug === slug && !w.draft);

function levelOf(work: Work, c: Chapter, f: Format): Level {
  const ov = readKey("overrides") as { access?: Record<string, Partial<Record<Format, Level>>> } | null;
  const admin = ov?.access?.[`${work.slug}/${c.slug}`]?.[f];
  if (admin) return admin;
  const set = c.open?.[f];
  if (set) return set;
  const i = (work.chapters || []).findIndex((x) => x.slug === c.slug);
  if (i < 2) return "guest";
  return c.access === "free" ? "user" : "sub";
}

const rank: Record<Role, number> = { guest: 0, user: 1, subscriber: 2 };
const need: Record<Exclude<Level, "paper">, number> = { guest: 0, user: 1, sub: 2 };

export function canOpenServer(role: Role, work: Work, c: Chapter, f: Format): boolean {
  if (c.soon || c.soonIn?.includes(f)) return false;
  if (!c.formats?.includes(f)) return false;
  const lv = levelOf(work, c, f);
  return lv !== "paper" && rank[role] >= need[lv];
}

// Видео, приложенное к странице «Графики» (сама версия «Видео» не отмечена), открывается вместе с ней.
// Текст главы сюда не относится никогда: у графики своя подпись (gtext).
// Если версия отмечена отдельно — у неё свой уровень доступа.
export function canOpenPart(role: Role, work: Work, c: Chapter, f: Format): boolean {
  return canOpenServer(role, work, c, !c.formats?.includes(f) && f === "video" && c.formats?.includes("image") ? "image" : f);
}

export function roleOfUser(u: { confirmed: number; sub_until: number } | null): Role {
  if (!u) return "guest";
  if (u.sub_until > Date.now()) return "subscriber";
  // почта не подтверждена — доступ как у гостя (решение автора 26.12.2026)
  return u.confirmed ? "user" : "guest";
}

// существует ли страница, к которой пишут комментарии / ставят лайк
export function slugExists(slug: string): boolean {
  // благодарности: общая колонка платных подписчиков и каждая карточка автора (у карточек свой id)
  if (slug === "thanks-patrons") return true;
  if (slug.startsWith("thanks-")) {
    const t = readKey("thanks") as { helpers?: { id?: string }[] } | null;
    return !!t && Array.isArray(t.helpers) && t.helpers.some((h) => h && `thanks-${h.id}` === slug);
  }
  if (slug.startsWith("news-")) {
    const news = readKey("news");
    return Array.isArray(news) && news.some((p: { id?: string }) => `news-${p.id}` === slug);
  }
  return !!findWorkServer(slug);
}
