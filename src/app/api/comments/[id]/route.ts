import type { NextRequest } from "next/server";
import { adminFromRequest, sameOrigin } from "@/server/auth";
import { cleanText, getComment, listComments, removeComment } from "@/server/comments";
import { getDb } from "@/server/db";
import { fail, json, readJson } from "@/server/http";
import { BAN_COMMENTS, isBanned, userFromRequest } from "@/server/users";

export const dynamic = "force-dynamic";

// чей комментарий: свой может править и удалять только его автор (автор сайта — свои, из админки)
function owner(req: NextRequest, c: { user_id: number | null; author: number }) {
  if (c.author) return adminFromRequest(req)?.role === "author";
  const u = userFromRequest(req);
  return !!u && c.user_id === u.id;
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return fail(403, "Запрос отклонён");
  const { id } = await params;
  const c = getComment(id);
  if (!c || c.deleted) return fail(404, "Комментарий не найден");
  if (!owner(req, c)) return fail(403, "Это не ваш комментарий");
  if (isBanned(userFromRequest(req))) return fail(403, BAN_COMMENTS);
  const body = await readJson(req, 16 * 1024);
  if (!body.ok) return body.res;
  const text = cleanText((body.data as Record<string, unknown>)?.text);
  if (!text) return fail(400, "Комментарий пустой или длиннее 2000 символов");
  getDb().prepare("UPDATE comments SET text = ?, edited = ? WHERE id = ?").run(text, Date.now(), id);
  return json({ ok: true, list: listComments(c.slug) });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return fail(403, "Запрос отклонён");
  const { id } = await params;
  const c = getComment(id);
  if (!c || c.deleted) return fail(404, "Комментарий не найден");
  if (!owner(req, c)) return fail(403, "Это не ваш комментарий");
  if (isBanned(userFromRequest(req))) return fail(403, BAN_COMMENTS);
  removeComment(id);
  return json({ ok: true, list: listComments(c.slug) });
}
