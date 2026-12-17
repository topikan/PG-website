import type { NextRequest } from "next/server";
import { getDb } from "@/server/db";
import { saveImage } from "@/server/content";
import { fail, guardUser, json, readJson } from "@/server/http";
import { accountView, nickReserved, nickTaken, nickKey, normNick, parseNotify, userFromRequest } from "@/server/users";

export const dynamic = "force-dynamic";

// Кто я: аккаунт, оплаты, книги, за которыми слежу, лайки. Гостю — null.
export function GET(req: NextRequest) {
  const u = userFromRequest(req);
  return json(u ? accountView(u) : null);
}

// Изменить ник, фото, настройки уведомлений
export async function PATCH(req: NextRequest) {
  const g = guardUser(req, { write: true });
  if (!g.ok) return g.res;
  const body = await readJson(req, 3 * 1024 * 1024);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  const db = getDb();
  const u = g.user;
  if (d.nick !== undefined) {
    const n = normNick(d.nick);
    if (!n) return json({ error: "Ник — от 2 до 32 символов: буквы, цифры, пробел, точка, дефис, подчёркивание", fields: { nick: "Неверный ник" } }, 400);
    if (nickKey(n) !== u.nick_key && (nickReserved(n) || nickTaken(n, u.id))) return json({ error: "Этот ник уже занят", fields: { nick: "Этот ник уже занят" } }, 409);
    db.prepare("UPDATE users SET nick = ?, nick_key = ? WHERE id = ?").run(n, nickKey(n), u.id);
  }
  if (d.avatar !== undefined) {
    if (d.avatar === null) db.prepare("UPDATE users SET avatar = NULL WHERE id = ?").run(u.id);
    else if (typeof d.avatar === "string" && d.avatar.startsWith("data:image/")) {
      try {
        db.prepare("UPDATE users SET avatar = ? WHERE id = ?").run(saveImage(d.avatar), u.id);
      } catch (e) {
        return fail(400, (e as Error).message);
      }
    } else return fail(400, "Неверное фото");
  }
  if (d.notify !== undefined) {
    if (!d.notify || typeof d.notify !== "object") return fail(400, "Неверные настройки");
    const n = parseNotify(JSON.stringify(d.notify));
    db.prepare("UPDATE users SET notify = ? WHERE id = ?").run(JSON.stringify(n), u.id);
  }
  return json(accountView(userFromRequest(req)!));
}
