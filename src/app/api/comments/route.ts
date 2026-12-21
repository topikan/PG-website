import type { NextRequest } from "next/server";
import { adminFromRequest, sameOrigin } from "@/server/auth";
import { slugExists } from "@/server/catalog";
import { addComment, cleanText, getComment, listComments, SLUG_RE } from "@/server/comments";
import { logAction } from "@/server/content";
import { fail, json, readJson } from "@/server/http";
import { limited } from "@/server/limit";
import { tgComment } from "@/server/telegram";
import { BAN_COMMENTS, isBanned, userFromRequest } from "@/server/users";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("slug") || "";
  if (!SLUG_RE.test(slug)) return fail(400, "Неверный адрес");
  const user = userFromRequest(req);
  const admin = adminFromRequest(req);
  // забаненному комментарии закрыты и для чтения
  if (isBanned(user)) return json([]);
  // комментарии к благодарностям — только для зарегистрированных
  // благодарности: читать могут все, писать — только зарегистрированные (как везде)
  const res = json(listComments(slug, admin?.role === "author" ? "author" : user ? `u${user.id}` : undefined));
  res.headers.set("Cache-Control", "no-store");
  return res;
}

// Новый комментарий или ответ. Пишут вошедшие с подтверждённой почтой; автор — из админки.
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail(403, "Запрос отклонён");
  const body = await readJson(req, 16 * 1024);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  const admin = adminFromRequest(req);
  const asAuthor = d.asAuthor === true && admin?.role === "author";
  const user = asAuthor ? null : userFromRequest(req);
  if (!asAuthor) {
    if (!user) return fail(401, "Войдите, чтобы комментировать");
    if (!user.confirmed) return fail(403, "Сначала подтвердите почту — код в письме");
    if (user.no_comments) return fail(403, "Администратор запретил вам оставлять комментарии");
    if (isBanned(user)) return fail(403, BAN_COMMENTS);
  }
  const slug = typeof d.slug === "string" ? d.slug : "";
  if (!SLUG_RE.test(slug) || !slugExists(slug)) return fail(404, "Нет такой страницы");
  const text = cleanText(d.text);
  if (!text) return fail(400, "Комментарий пустой или длиннее 2000 символов");
  let parent: string | null = null;
  if (d.parent !== undefined && d.parent !== null) {
    const p = typeof d.parent === "string" ? getComment(d.parent) : undefined;
    if (!p || p.slug !== slug || p.deleted || p.hidden) return fail(400, "Комментарий, на который вы отвечаете, удалён");
    parent = p.id;
  }
  // частота — после проверки текста: опечатки и ошибки не съедают лимит
  if (user) {
    if (limited(`cmt1:${user.id}`, 1, 15000)) return fail(429, "Не так быстро — подождите несколько секунд");
    if (limited(`cmt:${user.id}`, 40, 3600000)) return fail(429, "Слишком много комментариев за час");
  }
  const id = addComment(slug, text, parent, user?.id ?? null, asAuthor);
  if (!asAuthor && user) tgComment({ id, slug, nick: user.nick || "Без ника", text, reply: !!parent });
  if (asAuthor) logAction(`Автор (${admin!.login})`, `Ответил(а) в комментариях (${slug})`);
  return json({ ok: true, id, list: listComments(slug) });
}
