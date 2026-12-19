import type { NextRequest } from "next/server";
import { slugExists } from "@/server/catalog";
import { getDb } from "@/server/db";
import { fail, guardUser, json, readJson } from "@/server/http";
import { limited } from "@/server/limit";
import { BAN_LIKES, isBanned } from "@/server/users";

export const dynamic = "force-dynamic";

// Сколько лайков у каждой книги (видят все)
export function GET() {
  const rows = getDb().prepare("SELECT slug, COUNT(*) AS n FROM likes GROUP BY slug").all() as { slug: string; n: number }[];
  return json(Object.fromEntries(rows.map((r) => [r.slug, r.n])));
}

// Поставить / убрать лайк: один на аккаунт, только с подтверждённой почтой
export async function POST(req: NextRequest) {
  const g = guardUser(req, { write: true, confirmed: true });
  if (!g.ok) return g.res;
  if (isBanned(g.user)) return fail(403, BAN_LIKES);
  if (limited(`like:${g.user.id}`, 60, 3600000)) return fail(429, "Слишком часто — попробуйте позже");
  const body = await readJson(req, 1024);
  if (!body.ok) return body.res;
  const { slug, on } = (body.data || {}) as { slug?: unknown; on?: unknown };
  // лайкать можно книги и новости (news-<id>)
  if (typeof slug !== "string" || !/^[a-z0-9-]{1,80}$/.test(slug) || slug.startsWith("thanks-") || !slugExists(slug)) return fail(404, "Нет такой страницы");
  const db = getDb();
  if (on) db.prepare("INSERT OR IGNORE INTO likes (user_id, slug) VALUES (?, ?)").run(g.user.id, slug);
  else db.prepare("DELETE FROM likes WHERE user_id = ? AND slug = ?").run(g.user.id, slug);
  const n = (db.prepare("SELECT COUNT(*) AS n FROM likes WHERE slug = ?").get(slug) as { n: number }).n;
  return json({ ok: true, count: n });
}
