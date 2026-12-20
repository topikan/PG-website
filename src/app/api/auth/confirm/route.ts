import type { NextRequest } from "next/server";
import { giftFirst5 } from "@/server/gifts";
import { getDb } from "@/server/db";
import { fail, guardOrigin, json, readJson } from "@/server/http";
import { tgRegistered } from "@/server/telegram";
import { getUser, normEmail, useCode, useLink, userByEmail, userFromRequest } from "@/server/users";

export const dynamic = "force-dynamic";

/*
  Подтверждение почты: кодом из письма (нужно быть в аккаунте) или ссылкой из письма (работает и на другом устройстве).
  email=true — подтверждение новой почты при её смене.
*/
export async function POST(req: NextRequest) {
  const bad = guardOrigin(req);
  if (bad) return bad;
  const body = await readJson(req, 2048);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  const kind = d.email === true ? "email" : "confirm";
  const db = getDb();
  let userId: number;
  let extra: string | null;
  if (typeof d.token === "string") {
    const r = useLink(d.token, kind);
    if (!r) return fail(400, "Ссылка устарела или уже использована. Запросите новое письмо.");
    userId = r.userId;
    extra = r.extra;
  } else {
    const u = userFromRequest(req);
    if (!u) return fail(401, "Войдите в аккаунт, чтобы ввести код");
    const r = useCode(u.id, kind, d.code);
    if (!r.ok) return fail(400, r.error);
    userId = u.id;
    extra = r.extra;
  }
  const firstTime = kind === "confirm" && !getUser(userId)?.confirmed;
  if (kind === "email") {
    const email = normEmail(extra);
    if (!email) return fail(400, "Ошибка смены почты");
    const other = userByEmail(email);
    if (other && other.id !== userId) return fail(409, "Эта почта уже занята другим аккаунтом");
    db.prepare("UPDATE users SET email = ?, confirmed = 1 WHERE id = ?").run(email, userId);
  } else db.prepare("UPDATE users SET confirmed = 1 WHERE id = ?").run(userId);
  const u = getUser(userId);
  if (firstTime && u) tgRegistered(u.nick);
  // подарок первым 5 (если включён в админке) — не ждём письма
  void giftFirst5(userId).catch(() => {});
  return json({ ok: true, nick: u?.nick });
}
