import type { Chapter, Format, Work } from "@/data/works";
import { getOverrides } from "./overrides";

// pending — аккаунт есть, но почта не подтверждена: доступ как у гостя, только вместо "зарегистрируйтесь" — "подтвердите почту"
export type Role = "guest" | "pending" | "user" | "subscriber";

// Статусы — как их называет автор: в два слова, чтобы сразу было понятно
export const roleLabel: Record<Role, string> = {
  guest: "Гость сайта",
  pending: "Гость сайта (почта не подтверждена)",
  user: "Зарегистрированный пользователь",
  subscriber: "Платный подписчик",
};

/*
  Доступ задаётся отдельно для каждой главы / рассказа / серии и для каждой версии (текст, аудио, видео):
  - guest — открыто всем, даже без регистрации;
  - user  — откроется после бесплатной регистрации;
  - sub   — откроется после оформления подписки;
  - paper — только в бумажной версии (на сайте не открывается никому).
  Ознакомительных обрезков больше нет: эпизод либо открыт целиком, либо закрыт.
*/
export type Level = "guest" | "user" | "sub" | "paper";

const rank: Record<Role, number> = { guest: 0, pending: 0, user: 1, subscriber: 2 };
const need: Record<Exclude<Level, "paper">, number> = {
  guest: 0,
  user: 1,
  sub: 2,
};

export function levelOf(work: Work, c: Chapter, format: Format): Level {
  // сначала — то, что автор поменял в админке
  const admin = getOverrides().access?.[`${work.slug}/${c.slug}`]?.[format];
  if (admin) return admin;
  const set = c.open?.[format];
  if (set) return set;
  // пока автор не прислал правила книги: первые две главы открыты всем, дальше — по старой пометке книги
  const i = (work.chapters || []).findIndex((x) => x.slug === c.slug);
  if (i < 2) return "guest";
  return c.access === "free" ? "user" : "sub";
}

export function isOpen(role: Role, level: Level): boolean {
  return level !== "paper" && rank[role] >= need[level];
}

// ещё не вышла (во всех версиях или только в этой)
export const isSoon = (c: Chapter, format: Format) =>
  !!c.soon || !!c.soonIn?.includes(format);

export function canOpen(
  role: Role,
  work: Work,
  c: Chapter,
  format: Format,
): "full" | "locked" {
  if (isSoon(c, format)) return "locked"; // ещё не вышла — закрыта для всех
  return isOpen(role, levelOf(work, c, format)) ? "full" : "locked";
}

// Сколько секунд аудио можно слушать: всё или ничего
export function audioLimit(role: Role, work: Work, c: Chapter): number {
  return canOpen(role, work, c, "audio") === "full" ? Infinity : 0;
}

// Чего не хватает, чтобы открыть
export function needs(
  role: Role,
  level: Level,
): "register" | "subscribe" | "paper" | null {
  if (isOpen(role, level)) return null;
  if (level === "paper") return "paper";
  if (rank[role] === 0 && level === "user") return "register";
  return "subscribe";
}

// Надпись под эпизодом — слова автора
export function accessText(
  role: Role,
  level: Level,
  format: Format,
  label = "",
): { text: string; kind: "open" | "register" | "subscribe" | "paper" } {
  const n = needs(role, level);
  void label;
  if (!n) {
    // по просьбе автора — везде одинаково, без «открыт / открыта»
    return {
      kind: "open",
      text: `Открыто для ${format === "audio" ? "прослушивания" : format === "text" ? "чтения" : "просмотра"}`,
    };
  }
  if (n === "register")
    return { kind: n, text: role === "pending" ? "Откроется после подтверждения почты" : "Откроется после бесплатной регистрации на сайте" };
  if (n === "subscribe")
    return {
      kind: n,
      text: "Откроется после оформления платной ежемесячной подписки",
    };
  return {
    kind: n,
    text: "Можно ознакомиться только в бумажной версии сборника",
  };
}
