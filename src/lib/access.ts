import type { Access } from "@/data/works";

export type Role = "guest" | "user" | "subscriber";

export const roleLabel: Record<Role, string> = {
  guest: "Гость",
  user: "Зарегистрирован",
  subscriber: "Подписчик",
};

// Правила доступа из ТЗ:
// - гость видит и слушает только ознакомительные фрагменты, даже у бесплатного;
// - зарегистрированный получает бесплатное целиком, платное — только фрагмент;
// - подписчик получает всё.
export function hasFullAccess(role: Role, access: Access): boolean {
  if (role === "subscriber") return true;
  if (role === "user") return access === "free";
  return false;
}

// Длина ознакомительного фрагмента. В прототипе — 15 секунд тестового звука,
// на сайте будет по правилам автора (первые главы, первые 10 минут и т.п.).
export const PREVIEW_SECONDS = 15;

export function lockReason(role: Role, access: Access): string {
  if (hasFullAccess(role, access)) return "";
  if (role === "guest" && access === "free") return "Зарегистрируйтесь бесплатно, чтобы слушать целиком";
  return "Полностью — по подписке";
}
