import "server-only";
import { pages0 } from "@/data/pages";
import { getComment, removeComment } from "./comments";
import { logAction, readKey } from "./content";
import { getDb } from "./db";
import { sendLater, sendSubThanks } from "./mail";
import { getUser } from "./users";

/*
  Действия администратора, общие для админки и Telegram-бота:
  комментарии (скрыть / вернуть / снять жалобы / удалить / изменить текст), бан, решение по оплате.
  by — подпись для журнала: «Павел (login)» или «Супруга (login)».
*/
export const whoName = (role: string, login: string) => `${role === "pavel" ? "Павел" : "Супруга"} (${login})`;
const DAY = 86400000;
export const LIFE_BAN = 8.64e15; // «пожизненно»: без срока, снимает только автор
const short = (t: string) => `"${t.slice(0, 40)}${t.length > 40 ? "…" : ""}"`;

export type Res = { ok: true; note?: string } | { ok: false; code: number; error: string };

export function commentAct(id: string, action: "hide" | "unhide" | "dismiss" | "delete", by: string): Res {
  const c = getComment(id);
  if (!c || c.deleted) return { ok: false, code: 404, error: "Комментарий уже удалён" };
  const db = getDb();
  const s = short(c.text);
  if (action === "hide") db.prepare("UPDATE comments SET hidden = 1 WHERE id = ?").run(c.id), logAction(by, `Скрыл(а) комментарий ${s}`);
  else if (action === "unhide") db.prepare("UPDATE comments SET hidden = 0 WHERE id = ?").run(c.id), logAction(by, `Вернул(а) комментарий ${s}`);
  else if (action === "dismiss") db.prepare("DELETE FROM comment_reports WHERE comment_id = ?").run(c.id), logAction(by, `Снял(а) жалобы с комментария ${s}`);
  else removeComment(c.id), logAction(by, `Удалил(а) комментарий ${s}`);
  return { ok: true };
}

export function commentEdit(id: string, text: string, by: string): Res {
  const c = getComment(id);
  if (!c || c.deleted) return { ok: false, code: 404, error: "Комментарий уже удалён" };
  getDb().prepare("UPDATE comments SET text = ?, hidden = 0 WHERE id = ?").run(text, c.id);
  logAction(by, `Изменил(а) и опубликовал(а) комментарий ${short(c.text)} → ${short(text)}`);
  return { ok: true };
}

export const BAN_DAYS: Record<string, [number, string]> = { week: [7, "на неделю"], month: [30, "на месяц"], year: [365, "на год"], life: [0, "ПОЖИЗНЕННО"] };

// бан: комментарии (читать и писать) и лайки закрыты; книги, подписка, донаты — как обычно.
// срок: до даты YYYY-MM-DD (снимается в 00:00 по Москве в этот день), на неделю/месяц/год или ПОЖИЗНЕННО
export function banUser(userId: number, term: string, untilDate: unknown, reason: string, by: string): Res & { what?: string } {
  const u = getUser(userId);
  if (!u) return { ok: false, code: 404, error: "Пользователь не найден" };
  let until: number;
  let what: string;
  if (term === "date") {
    const m = typeof untilDate === "string" ? untilDate.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
    until = m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) - 3 * 3600 * 1000 : NaN;
    if (!Number.isFinite(until) || until <= Date.now() || until > Date.now() + 50 * 365 * DAY) return { ok: false, code: 400, error: "Выберите дату снятия блокировки — не раньше завтрашнего дня" };
    what = `до ${m![3]}.${m![2]}.${m![1]}`;
  } else {
    const t = BAN_DAYS[term];
    if (!t) return { ok: false, code: 400, error: "Выберите срок: до даты или ПОЖИЗНЕННО" };
    until = term === "life" ? LIFE_BAN : Date.now() + t[0] * DAY;
    what = t[1];
  }
  getDb().prepare("UPDATE users SET ban_until = ?, ban_reason = ? WHERE id = ?").run(until, reason || null, userId);
  logAction(by, `Забанил(а) ${what}: ${u.nick}${reason ? ` — "${reason.slice(0, 120)}"` : ""}`);
  return { ok: true, what };
}

// Подтвердить или отклонить оплату. Подтверждение продлевает подписку от конца текущей (а не от сегодня).
// Одно решение на заявку: если другой администратор уже решил — ничего не меняем (защита от двойного продления).
export function decidePayment(id: string, ok: boolean, reason: string | null, by: string): Res {
  if (!/^[a-f0-9]{16}$/.test(id)) return { ok: false, code: 404, error: "Оплата не найдена" };
  const db = getDb();
  const now = Date.now();
  const r = db.prepare("UPDATE payments SET status = ?, reason = ?, decided = ?, decided_by = ? WHERE id = ? AND status = 'pending'").run(ok ? "ok" : "rejected", ok ? null : reason || "", now, by, id);
  if (!r.changes) {
    const p = db.prepare("SELECT status, decided_by FROM payments WHERE id = ?").get(id) as { status: string; decided_by: string | null } | undefined;
    return { ok: false, code: 409, error: p ? `Эту оплату уже ${p.status === "ok" ? "подтвердил(а)" : "отклонил(а)"} ${p.decided_by || "администратор"}` : "Оплата не найдена" };
  }
  const p = db.prepare("SELECT p.*, u.nick, u.email, u.confirmed, u.sub_until FROM payments p JOIN users u ON u.id = p.user_id WHERE p.id = ?").get(id) as
    | { email: string; confirmed: number; user_id: number; months: number; amount: number; cur: string; nick: string; sub_until: number }
    | undefined;
  if (!p) return { ok: true }; // пользователь уже удалён
  if (ok) {
    const from = new Date(Math.max(now, p.sub_until || 0));
    from.setMonth(from.getMonth() + p.months);
    db.prepare("UPDATE users SET sub_until = ? WHERE id = ?").run(from.getTime(), p.user_id);
    // письмо-благодарность от автора (текст — из админки); не ждём отправки
    if (p.confirmed) {
      const pg = (readKey("pages") || {}) as { mail?: Partial<typeof pages0.mail> };
      const m = { ...pages0.mail };
      for (const k of ["subject", "title", "text"] as const) if (typeof pg.mail?.[k] === "string" && pg.mail[k]!.trim()) m[k] = pg.mail[k]!;
      sendLater(sendSubThanks(p.email, p.nick, m, from.getTime(), p.months));
    }
  }
  logAction(by, `${ok ? "Подтвердил(а)" : "Отклонил(а)"} оплату ${p.amount}${p.cur === "USD" ? " $" : " ₽"} от ${p.nick}`);
  return { ok: true };
}
