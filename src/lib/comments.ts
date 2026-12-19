import type { Account } from "@/components/RoleProvider";

/*
  Хранилище комментариев (в прототипе — браузер, на сервере — база).
  Общее для страницы книги и админки.
*/
export const MAX = 2000;

export type C = {
  id: string;
  authorId: string;
  name: string;
  hue: number;
  avatar?: string;
  sub: boolean;
  text: string;
  created: number;
  edited?: number;
  parent?: string;
  deleted?: boolean;
  hidden?: boolean;
  reports?: string[]; // кто пожаловался
  demo?: boolean;
  author?: boolean; // написал сам автор (из админки)
  likes?: number; // сердечки
  liked?: boolean; // я уже поставил
};

// Автор на сайте: имя и фото в кружке, под фото — «АВТОР»
export const AUTHOR = {
  id: "author",
  name: "Паль Городенский",
  photo: "/brand/author.webp",
};

export const key = (slug: string) => `pg-comments:${slug}`;
export const meId = (a: Account) => `u${a.id}`;

export const isC = (v: unknown): v is C[] =>
  Array.isArray(v) &&
  v.every(
    (c) =>
      c &&
      typeof c.id === "string" &&
      typeof c.text === "string" &&
      typeof c.created === "number",
  );

// данные из хранилища не доверяем: фото — только картинка, текст и имя — строки разумной длины
export const clean = (c: C): C => ({
  ...c,
  name: String(c.name || "Читатель").slice(0, 40),
  text: String(c.text).slice(0, MAX),
  hue: Number(c.hue) || 0,
  avatar:
    typeof c.avatar === "string" &&
    /^data:image\/(webp|jpeg|png);base64,/.test(c.avatar)
      ? c.avatar
      : undefined,
  reports: Array.isArray(c.reports)
    ? c.reports.filter((x) => typeof x === "string")
    : undefined,
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function load(slug: string, _seed?: boolean): C[] {
  try {
    const v = JSON.parse(localStorage.getItem(key(slug)) || "null");
    // примеры из прототипа (demo) больше не показываем, даже если остались в браузере
    if (isC(v)) return v.map(clean).filter((c) => !c.demo);
  } catch {}
  return [];
}

export function saveComments(slug: string, list: C[]) {
  try {
    localStorage.setItem(key(slug), JSON.stringify(list));
  } catch {}
}

// заблокированные админом пользователи не могут писать
export function isBanned(userId: string | null): boolean {
  if (!userId || typeof window === "undefined") return false;
  try {
    const d = JSON.parse(localStorage.getItem("pg-admin-data") || "{}");
    return Array.isArray(d?.bans) && d.bans.includes(userId);
  } catch {
    return false;
  }
}
