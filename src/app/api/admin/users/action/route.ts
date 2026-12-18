import type { NextRequest } from "next/server";
import { LIFETIME } from "@/data/payment";
import { logAction } from "@/server/content";
import { getDb } from "@/server/db";
import { fail, guardAdmin, json, readJson } from "@/server/http";
import { getUser } from "@/server/users";

export const dynamic = "force-dynamic";
const who = (role: string, login: string) => `${role === "pavel" ? "Павел" : "Супруга"} (${login})`;

/*
  Действия с пользователем: block / unblock (не может войти, все входы завершаются),
  mute / unmute (запрет комментариев), sub (подписка до даты; 0 — отменить), delete (удалить навсегда).
*/
export async function POST(req: NextRequest) {
  const g = guardAdmin(req, true);
  if (!g.ok) return g.res;
  const body = await readJson(req, 2048);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  const id = typeof d.id === "string" && /^u\d{1,12}$/.test(d.id) ? Number(d.id.slice(1)) : 0;
  const u = id ? getUser(id) : undefined;
  if (!u) return fail(404, "Пользователь не найден");
  const db = getDb();
  const by = who(g.admin.role, g.admin.login);
  switch (d.action) {
    case "block":
      db.prepare("UPDATE users SET blocked = 1 WHERE id = ?").run(id);
      db.prepare("DELETE FROM user_sessions WHERE user_id = ?").run(id);
      logAction(by, `Заблокировал(а): ${u.nick}`);
      break;
    case "unblock":
      db.prepare("UPDATE users SET blocked = 0 WHERE id = ?").run(id);
      logAction(by, `Разблокировал(а): ${u.nick}`);
      break;
    case "mute":
      db.prepare("UPDATE users SET no_comments = 1 WHERE id = ?").run(id);
      logAction(by, `Запретил(а) комментарии: ${u.nick}`);
      break;
    case "unmute":
      db.prepare("UPDATE users SET no_comments = 0 WHERE id = ?").run(id);
      logAction(by, `Снял(а) запрет на комментарии: ${u.nick}`);
      break;
    case "sub": {
      const until = Number(d.until);
      if (!Number.isFinite(until) || until < 0 || (until > Date.now() + 20 * 365 * 86400000 && until !== LIFETIME)) return fail(400, "Неверная дата");
      db.prepare("UPDATE users SET sub_until = ? WHERE id = ?").run(Math.round(until), id);
      logAction(
        by,
        until === LIFETIME
          ? `Выдал(а) подписку навсегда: ${u.nick}`
          : until > Date.now()
            ? `Продлил(а) подписку до ${new Date(until).toLocaleDateString("ru-RU")}: ${u.nick}`
            : `Отменил(а) подписку: ${u.nick}`,
      );
      break;
    }
    case "confirm":
      // подтвердить почту вручную (например, если письмо с кодом не дошло)
      db.prepare("UPDATE users SET confirmed = 1 WHERE id = ?").run(id);
      db.prepare("DELETE FROM codes WHERE user_id = ? AND kind = 'confirm'").run(id);
      logAction(by, `Подтвердил(а) почту вручную: ${u.nick}`);
      break;
    case "delete":
      db.prepare("DELETE FROM users WHERE id = ?").run(id);
      logAction(by, `Удалил(а) пользователя: ${u.nick}`);
      break;
    default:
      return fail(400, "Неизвестное действие");
  }
  return json({ ok: true });
}
