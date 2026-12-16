import { demoComments } from "@/data/demoComments";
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
};

// Автор на сайте: имя и фото в кружке, под фото — «АВТОР»
export const AUTHOR = {
  id: "author",
  name: "Паль Городенский",
  photo: "/brand/author.webp",
};

export const key = (slug: string) => `pg-comments:${slug}`;
export const meId = (a: Account) => `u${a.created}`;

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

export function load(slug: string, seed = !slug.startsWith("news-")): C[] {
  try {
    const v = JSON.parse(localStorage.getItem(key(slug)) || "null");
    if (isC(v)) return v.map(clean);
  } catch {}
  if (!seed) return [];
  // первый раз — примеры, чтобы было видно, как это выглядит
  const now = Date.now();
  return demoComments.map((s) => ({
    id: s.id,
    authorId: `demo-${s.id}`,
    name: s.name,
    hue: s.hue,
    sub: s.sub,
    text: s.text,
    created: now - s.ago,
    parent: s.parent,
    demo: true,
  }));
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
