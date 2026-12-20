import type { NextRequest } from "next/server";
import { getComment } from "@/server/comments";
import { getDb } from "@/server/db";
import { fail, guardUser, json } from "@/server/http";
import { limited } from "@/server/limit";
import { tgReport } from "@/server/telegram";
import { BAN_COMMENTS, isBanned } from "@/server/users";

export const dynamic = "force-dynamic";

// Пожаловаться на комментарий (одна жалоба от человека; на свой — нельзя)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = guardUser(req, { write: true, confirmed: true });
  if (!g.ok) return g.res;
  if (isBanned(g.user)) return fail(403, BAN_COMMENTS);
  if (limited(`report:${g.user.id}`, 30, 3600000)) return fail(429, "Слишком много жалоб");
  const { id } = await params;
  const c = getComment(id);
  if (!c || c.deleted || c.hidden) return fail(404, "Комментарий не найден");
  if (c.user_id === g.user.id) return fail(400, "Нельзя пожаловаться на свой комментарий");
  const r = getDb().prepare("INSERT OR IGNORE INTO comment_reports (comment_id, user_id) VALUES (?, ?)").run(id, g.user.id);
  if (r.changes) tgReport(id, g.user.nick);
  return json({ ok: true });
}
