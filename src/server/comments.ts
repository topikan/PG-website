import "server-only";
import crypto from "node:crypto";
import { getDb } from "./db";

/*
  Комментарии к книгам и новостям. Автор (Павел, вошедший в админку) пишет от имени «Паль Городенский»,
  и только в его комментариях работают ссылки (это проверяет и страница, и сервер).
*/
export const MAX = 2000;
export const SLUG_RE = /^[a-z0-9-]{1,100}$/;

type Row = {
  id: string;
  slug: string;
  user_id: number | null;
  author: number;
  parent: string | null;
  text: string;
  created: number;
  edited: number | null;
  deleted: number;
  hidden: number;
  nick: string | null;
  avatar: string | null;
  hue: number | null;
  sub_until: number | null;
  reports: number;
  likes: number;
};

const SELECT = `SELECT c.*, u.nick, u.avatar, u.hue, u.sub_until,
  (SELECT COUNT(*) FROM comment_reports r WHERE r.comment_id = c.id) AS reports,
  (SELECT COUNT(*) FROM comment_likes l WHERE l.comment_id = c.id) AS likes
  FROM comments c LEFT JOIN users u ON u.id = c.user_id`;

function view(r: Row, forAdmin: boolean) {
  const gone = !!r.deleted || (!forAdmin && !!r.hidden);
  return {
    id: r.id,
    slug: r.slug,
    authorId: r.author ? "author" : r.user_id ? `u${r.user_id}` : "deleted",
    name: r.author ? "Паль Городенский" : (r.nick ?? "Удалённый пользователь"),
    hue: r.hue ?? 0,
    avatar: r.avatar || undefined,
    sub: !!(r.sub_until && r.sub_until > Date.now()),
    text: gone ? "" : r.text,
    created: r.created,
    edited: r.edited || undefined,
    parent: r.parent || undefined,
    deleted: gone || undefined,
    hidden: forAdmin ? !!r.hidden || undefined : undefined,
    author: !!r.author || undefined,
    reports: forAdmin && r.reports ? Array.from({ length: r.reports }, (_, i) => String(i)) : undefined,
    likes: gone ? 0 : r.likes || 0,
  };
}

export function listComments(slug: string, me?: string) {
  const rows = getDb().prepare(`${SELECT} WHERE c.slug = ? ORDER BY c.created`).all(slug) as Row[];
  // скрытые и удалённые без ответов не показываем вовсе
  const hasReplies = new Set(rows.filter((r) => !r.deleted && !r.hidden).map((r) => r.parent).filter(Boolean));
  const mine = me
    ? new Set((getDb().prepare("SELECT l.comment_id FROM comment_likes l JOIN comments c ON c.id = l.comment_id WHERE c.slug = ? AND l.who = ?").all(slug, me) as { comment_id: string }[]).map((x) => x.comment_id))
    : null;
  return rows
    .filter((r) => (!r.deleted && !r.hidden) || hasReplies.has(r.id))
    .map((r) => ({ ...view(r, false), ...(mine?.has(r.id) ? { liked: true } : {}) }));
}

// лайк комментария (повторный — снимает); возвращает новое число
export function likeComment(id: string, who: string, on: boolean) {
  const db = getDb();
  if (on) db.prepare("INSERT OR IGNORE INTO comment_likes (comment_id, who, t) VALUES (?, ?, ?)").run(id, who, Date.now());
  else db.prepare("DELETE FROM comment_likes WHERE comment_id = ? AND who = ?").run(id, who);
  return (db.prepare("SELECT COUNT(*) n FROM comment_likes WHERE comment_id = ?").get(id) as { n: number }).n;
}

export function listAllComments(limit = 1000) {
  const rows = getDb().prepare(`${SELECT} ORDER BY c.created DESC LIMIT ?`).all(limit) as Row[];
  return rows.map((r) => view(r, true));
}

export const getComment = (id: string) => getDb().prepare("SELECT * FROM comments WHERE id = ?").get(id) as Row | undefined;

export function addComment(slug: string, text: string, parent: string | null, userId: number | null, author: boolean) {
  const id = crypto.randomBytes(9).toString("base64url");
  getDb()
    .prepare("INSERT INTO comments (id, slug, user_id, author, parent, text, created) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(id, slug, userId, author ? 1 : 0, parent, text, Date.now());
  return id;
}

// удалить: если есть ответы — оставляем «комментарий удалён», чтобы не рвать ветку
export function removeComment(id: string) {
  const db = getDb();
  const replies = db.prepare("SELECT 1 FROM comments WHERE parent = ? LIMIT 1").get(id);
  if (replies) db.prepare("UPDATE comments SET deleted = 1, text = '' WHERE id = ?").run(id);
  else db.prepare("DELETE FROM comments WHERE id = ?").run(id);
}

// текст комментария: обрезаем пробелы, убираем управляющие символы, ограничиваем длину
export function cleanText(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\n{4,}/g, "\n\n\n").trim();
  return t.length >= 1 && t.length <= MAX ? t : null;
}
