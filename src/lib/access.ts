import type { Access, Chapter, Work } from "@/data/works";

export type Role = "guest" | "user" | "subscriber";

export const roleLabel: Record<Role, string> = {
  guest: "Гость",
  user: "Зарегистрирован",
  subscriber: "Подписчик",
};

// Полный доступ (правила из ТЗ):
// - гость — только ознакомительное, даже у бесплатного;
// - зарегистрированный — бесплатное целиком, платное — только ознакомительное;
// - подписчик — всё.
export function hasFullAccess(role: Role, access: Access): boolean {
  if (role === "subscriber") return true;
  if (role === "user") return access === "free";
  return false;
}

/*
  Ознакомительная часть — по правилам автора:
  - большие книги: первые две главы целиком (и аудио, и текст), остальные главы закрыты;
  - рассказы (сборники): первые 10 минут аудио и первые 5 страниц текста;
  - видео: бесплатные серии открыты, остальные закрыты (какие бесплатные — автор решает сам).
*/
export type Preview =
  | { kind: "whole" } // глава доступна целиком как ознакомительная
  | { kind: "part"; seconds: number; pages: number } // начало: минуты аудио и страницы текста
  | { kind: "none" }; // без доступа не открывается

export const STORY_PREVIEW = { seconds: 10 * 60, pages: 5 };

export function previewOf(work: Work, chapter: Chapter): Preview {
  const list = work.chapters || [];
  const index = list.findIndex((c) => c.slug === chapter.slug);
  if (work.unit === "рассказ") return { kind: "part", ...STORY_PREVIEW };
  if (work.unit === "серия") return chapter.access === "free" ? { kind: "whole" } : { kind: "none" };
  return index < 2 ? { kind: "whole" } : { kind: "none" };
}

// Что человек может открыть в главе прямо сейчас
export function canOpen(role: Role, work: Work, chapter: Chapter): "full" | "whole-preview" | "part" | "locked" {
  if (hasFullAccess(role, chapter.access)) return "full";
  const p = previewOf(work, chapter);
  if (p.kind === "whole") return "whole-preview";
  if (p.kind === "part") return "part";
  return "locked";
}

// Сколько секунд аудио можно слушать (Infinity — без ограничения, 0 — нельзя)
export function audioLimit(role: Role, work: Work, chapter: Chapter): number {
  const s = canOpen(role, work, chapter);
  if (s === "full" || s === "whole-preview") return Infinity;
  if (s === "part") return STORY_PREVIEW.seconds;
  return 0;
}

// Что не хватает для полного доступа
export function needs(role: Role, access: Access): "register" | "subscribe" | null {
  if (hasFullAccess(role, access)) return null;
  if (role === "guest" && access === "free") return "register";
  return "subscribe";
}
