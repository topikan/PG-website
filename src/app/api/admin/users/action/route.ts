import type { NextRequest } from "next/server";
import { LIFETIME } from "@/data/payment";
import { logAction } from "@/server/content";
import { getDb } from "@/server/db";
import { fail, guardAdmin, json, readJson } from "@/server/http";
import { letterEmail, sendMail, SITE } from "@/server/mail";
import { emailHash, getUser } from "@/server/users";

export const dynamic = "force-dynamic";
const who = (role: string, login: string) => `${role === "pavel" ? "Павел" : "Супруга"} (${login})`;

/*
  Действия с пользователем: block / unblock (не может войти, все входы завершаются),
  mute / unmute (запрет комментариев), sub (подписка до даты; 0 — отменить), delete (удалить навсегда).
*/
const DAY = 86400000;
const BAN_DAYS: Record<string, [number, string]> = { week: [7, "на неделю"], month: [30, "на месяц"], year: [365, "на год"], life: [0, "ПОЖИЗНЕННО"] };
const LIFE_BAN = 8.64e15; // «пожизненно»: без срока, снимает только автор
const cleanReason = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r/g, "").replace(/[«»“”„]/g, '"').trim().slice(0, max) : "");

export async function POST(req: NextRequest) {
  const g = guardAdmin(req, true);
  if (!g.ok) return g.res;
  const body = await readJson(req, 8192);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  // разрешить регистрацию с почты, удалённой навсегда (самого пользователя уже нет)
  if (d.action === "unban_email") {
    const h = typeof d.hash === "string" && /^[a-f0-9]{64}$/.test(d.hash) ? d.hash : "";
    const row = h ? (getDb().prepare("SELECT nick FROM banned_emails WHERE email_hash = ?").get(h) as { nick: string } | undefined) : undefined;
    if (!row) return fail(404, "Запись не найдена");
    getDb().prepare("DELETE FROM banned_emails WHERE email_hash = ?").run(h);
    logAction(who(g.admin.role, g.admin.login), `Разрешил(а) снова регистрироваться с почты: ${row.nick}`);
    return json({ ok: true });
  }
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
      db.prepare("DELETE FROM comment_likes WHERE who = ?").run(`u${id}`);
      logAction(by, `Удалил(а) пользователя: ${u.nick}`);
      break;
    case "ban": {
      // бан на время: комментарии (читать и писать) и лайки закрыты; книги, подписка, донаты — как обычно
      // срок: до выбранной даты (блокировка снимается в 00:00 по Москве в этот день) или ПОЖИЗНЕННО
      let until: number;
      let what: string;
      if (d.term === "date") {
        const m = typeof d.until === "string" ? d.until.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
        until = m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) - 3 * 3600 * 1000 : NaN;
        if (!Number.isFinite(until) || until <= Date.now() || until > Date.now() + 50 * 365 * DAY) return fail(400, "Выберите дату снятия блокировки — не раньше завтрашнего дня");
        what = `до ${m![3]}.${m![2]}.${m![1]}`;
      } else {
        const t = typeof d.term === "string" ? BAN_DAYS[d.term] : undefined;
        if (!t) return fail(400, "Выберите срок: до даты или ПОЖИЗНЕННО");
        until = d.term === "life" ? LIFE_BAN : Date.now() + t[0] * DAY;
        what = t[1];
      }
      const reason = cleanReason(d.reason, 1000);
      db.prepare("UPDATE users SET ban_until = ?, ban_reason = ? WHERE id = ?").run(until, reason || null, id);
      logAction(by, `Забанил(а) ${what}: ${u.nick}${reason ? ` — "${reason.slice(0, 120)}"` : ""}`);
      break;
    }
    case "unban":
      db.prepare("UPDATE users SET ban_until = 0, ban_reason = NULL WHERE id = ?").run(id);
      logAction(by, `Снял(а) бан: ${u.nick}`);
      break;
    case "ban_forever": {
      // бан навсегда: аккаунт удаляется отовсюду, с этой почты больше не зарегистрироваться, на почту — письмо с причиной
      const reason = cleanReason(d.reason, 3000);
      const text =
        "Ваш аккаунт на сайте удалён администратором. Зарегистрироваться заново с этой почты нельзя." +
        (reason ? `\n\nКомментарий администратора:\n${reason}` : "");
      const l = letterEmail({ title: "Аккаунт удалён", nick: u.nick, text, button: "Правила сайта", url: `${SITE}/faq/` });
      const mailed = await sendMail(u.email, "Ваш аккаунт удалён", l.html, l.text).catch(() => false);
      db.prepare("INSERT OR REPLACE INTO banned_emails (email_hash, nick, created, reason, by) VALUES (?, ?, ?, ?, ?)").run(emailHash(u.email), u.nick, Date.now(), reason || null, by);
      db.prepare("DELETE FROM users WHERE id = ?").run(id);
      db.prepare("DELETE FROM comment_likes WHERE who = ?").run(`u${id}`);
      logAction(by, `Забанил(а) навсегда и удалил(а): ${u.nick}${mailed ? " (письмо отправлено)" : " (письмо не ушло)"}`);
      return json({ ok: true, mailed });
    }
    default:
      return fail(400, "Неизвестное действие");
  }
  return json({ ok: true });
}
