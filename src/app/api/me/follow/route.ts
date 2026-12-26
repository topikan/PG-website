import type { NextRequest } from "next/server";
import { slugExists } from "@/server/catalog";
import { getDb } from "@/server/db";
import { fail, guardUser, json, readJson } from "@/server/http";

export const dynamic = "force-dynamic";

// Следить за книгой (письма о новых главах)
export async function POST(req: NextRequest) {
  const g = guardUser(req, { write: true });
  if (!g.ok) return g.res;
  const body = await readJson(req, 1024);
  if (!body.ok) return body.res;
  const { slug, on } = (body.data || {}) as { slug?: unknown; on?: unknown };
  if (typeof slug !== "string" || !/^[a-z0-9-]{1,80}$/.test(slug) || !slugExists(slug)) return fail(404, "Нет такой книги");
  const db = getDb();
  if (on && !g.user.confirmed) return fail(403, "Сначала подтвердите почту — код в письме");
  if (on) db.prepare("INSERT OR IGNORE INTO follows (user_id, slug) VALUES (?, ?)").run(g.user.id, slug);
  else db.prepare("DELETE FROM follows WHERE user_id = ? AND slug = ?").run(g.user.id, slug);
  return json({ ok: true });
}
