import type { NextRequest } from "next/server";
import { adminFromRequest, sameOrigin } from "@/server/auth";
import { getComment, likeComment } from "@/server/comments";
import { fail, json, readJson } from "@/server/http";
import { limited } from "@/server/limit";
import { BAN_LIKES, isBanned, userFromRequest } from "@/server/users";

export const dynamic = "force-dynamic";

// Лайк комментария: зарегистрированные с подтверждённой почтой и автор из админки; во время бана — нельзя
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return fail(403, "Запрос отклонён");
  const body = await readJson(req, 256);
  if (!body.ok) return body.res;
  const on = (body.data as { on?: unknown } | null)?.on === true;
  const admin = adminFromRequest(req);
  const user = admin?.role === "author" ? null : userFromRequest(req);
  if (!(admin?.role === "author") && !user) return fail(401, "Войдите, чтобы ставить лайки");
  if (user && !user.confirmed) return fail(403, "Подтвердите почту, чтобы ставить лайки");
  if (isBanned(user)) return fail(403, BAN_LIKES);
  const who = user ? `u${user.id}` : "author";
  if (limited(`clike:${who}`, 300, 3600000)) return fail(429, "Слишком часто — подождите немного");
  const { id } = await params;
  const c = getComment(id);
  if (!c || c.deleted || c.hidden) return fail(404, "Комментарий не найден");
  return json({ likes: likeComment(id, who, on), liked: on });
}
