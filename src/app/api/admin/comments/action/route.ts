import type { NextRequest } from "next/server";
import { cleanText } from "@/server/comments";
import { fail, guardAdmin, json, readJson } from "@/server/http";
import { commentAct, commentEdit, whoName } from "@/server/moderation";
import { tgCommentStatus } from "@/server/telegram";

export const dynamic = "force-dynamic";

// Модерация: hide / unhide (скрыть с сайта), dismiss (снять жалобы), delete (удалить), edit (изменить текст и опубликовать)
export async function POST(req: NextRequest) {
  const g = guardAdmin(req, true);
  if (!g.ok) return g.res;
  const body = await readJson(req, 16 * 1024);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  if (typeof d.id !== "string") return fail(404, "Комментарий не найден");
  const by = whoName(g.admin.role, g.admin.login);
  let r;
  if (d.action === "edit") {
    const text = cleanText(d.text);
    if (!text) return fail(400, "Комментарий пустой или длиннее 2000 символов");
    r = commentEdit(d.id, text, by);
  } else if (d.action === "hide" || d.action === "unhide" || d.action === "dismiss" || d.action === "delete") r = commentAct(d.id, d.action, by);
  else return fail(400, "Неизвестное действие");
  if (!r.ok) return fail(r.code, r.error);
  tgCommentStatus(d.id, d.action, by, "на сайте");
  return json({ ok: true });
}
