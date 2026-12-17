import type { NextRequest } from "next/server";
import { getComment, removeComment } from "@/server/comments";
import { logAction } from "@/server/content";
import { getDb } from "@/server/db";
import { fail, guardAdmin, json, readJson } from "@/server/http";

export const dynamic = "force-dynamic";
const who = (role: string, login: string) => `${role === "pavel" ? "Павел" : "Супруга"} (${login})`;

// Модерация: hide / unhide (скрыть с сайта), dismiss (снять жалобы), delete (удалить)
export async function POST(req: NextRequest) {
  const g = guardAdmin(req, true);
  if (!g.ok) return g.res;
  const body = await readJson(req, 1024);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  const c = typeof d.id === "string" ? getComment(d.id) : undefined;
  if (!c) return fail(404, "Комментарий не найден");
  const db = getDb();
  const by = who(g.admin.role, g.admin.login);
  const short = `«${c.text.slice(0, 40)}${c.text.length > 40 ? "…" : ""}»`;
  if (d.action === "hide") db.prepare("UPDATE comments SET hidden = 1 WHERE id = ?").run(c.id), logAction(by, `Скрыл(а) комментарий ${short}`);
  else if (d.action === "unhide") db.prepare("UPDATE comments SET hidden = 0 WHERE id = ?").run(c.id), logAction(by, `Вернул(а) комментарий ${short}`);
  else if (d.action === "dismiss") db.prepare("DELETE FROM comment_reports WHERE comment_id = ?").run(c.id), logAction(by, `Снял(а) жалобы с комментария ${short}`);
  else if (d.action === "delete") removeComment(c.id), logAction(by, `Удалил(а) комментарий ${short}`);
  else return fail(400, "Неизвестное действие");
  return json({ ok: true });
}
