import type { NextRequest } from "next/server";
import { getDb } from "@/server/db";
import { fail, guardUser, json, readJson } from "@/server/http";
import { limitedFast } from "@/server/limit";

export const dynamic = "force-dynamic";

// Где человек остановился (аудио и текст) — чтобы продолжить с того же места на другом устройстве.
const KEY = /^pg-(pos|last|book):[a-z0-9-]{1,80}(\/[a-z0-9-]{1,80})?$/;
const MAX = 1000; // мест на один аккаунт — хватит на все книги; самые старые вытесняются

function validVal(k: string, v: unknown): v is string {
  if (typeof v !== "string" || !v || v.length > 200) return false;
  if (k.startsWith("pg-pos:")) return /^\d{1,7}$/.test(v);
  if (k.startsWith("pg-last:")) return /^[a-z0-9-]{1,80}$/.test(v);
  try {
    const o = JSON.parse(v);
    return !!o && typeof o.ch === "string" && /^[a-z0-9-]{1,80}$/.test(o.ch) && Number.isInteger(o.i) && o.i >= 0;
  } catch {
    return false;
  }
}

export function GET(req: NextRequest) {
  const g = guardUser(req);
  if (!g.ok) return g.res;
  const items = getDb().prepare("SELECT k, v, t FROM places WHERE user_id = ? ORDER BY t DESC LIMIT ?").all(g.user.id, MAX);
  const res = json({ items });
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function POST(req: NextRequest) {
  const g = guardUser(req, { write: true });
  if (!g.ok) return g.res;
  if (limitedFast(`places:${g.user.id}`, 600, 10 * 60000)) return fail(429, "Слишком много запросов — подождите немного");
  const body = await readJson(req, 40000);
  if (!body.ok) return body.res;
  const list = (body.data as { items?: unknown } | null)?.items;
  if (!Array.isArray(list) || list.length > 100) return fail(400, "Неверные данные");
  const db = getDb();
  const now = Date.now();
  // пишем, только если это новее того, что уже есть
  const put = db.prepare("INSERT INTO places (user_id, k, v, t) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, k) DO UPDATE SET v = excluded.v, t = excluded.t WHERE excluded.t > places.t");
  const t: Record<string, number> = {};
  for (const x of list as { k?: unknown; v?: unknown; ago?: unknown }[]) {
    if (!x || typeof x.k !== "string" || !KEY.test(x.k) || !validVal(x.k, x.v)) continue;
    const ago = typeof x.ago === "number" && Number.isFinite(x.ago) && x.ago > 0 ? Math.min(x.ago, 366 * 86400) : 0;
    const at = now - Math.round(ago * 1000);
    if (put.run(g.user.id, x.k, x.v as string, at).changes) t[x.k] = at;
  }
  db.prepare("DELETE FROM places WHERE user_id = ? AND k NOT IN (SELECT k FROM places WHERE user_id = ? ORDER BY t DESC LIMIT ?)").run(g.user.id, g.user.id, MAX);
  return json({ t });
}
