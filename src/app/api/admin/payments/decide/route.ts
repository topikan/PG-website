import type { NextRequest } from "next/server";
import { logAction } from "@/server/content";
import { getDb } from "@/server/db";
import { fail, guardAdmin, json, readJson } from "@/server/http";

export const dynamic = "force-dynamic";
const who = (role: string, login: string) => `${role === "pavel" ? "Павел" : "Супруга"} (${login})`;

// Подтвердить или отклонить оплату. Подтверждение продлевает подписку от конца текущей (а не от сегодня).
export async function POST(req: NextRequest) {
  const g = guardAdmin(req, true);
  if (!g.ok) return g.res;
  const body = await readJson(req, 2048);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  if (typeof d.id !== "string" || !/^[a-f0-9]{16}$/.test(d.id)) return fail(404, "Оплата не найдена");
  const ok = d.ok === true;
  const reason = ok ? null : typeof d.reason === "string" ? d.reason.trim().slice(0, 300) : "";
  const db = getDb();
  const by = who(g.admin.role, g.admin.login);
  // одно решение на заявку: если другой администратор уже решил — ничего не меняем (защита от двойного продления)
  const now = Date.now();
  const r = db.prepare("UPDATE payments SET status = ?, reason = ?, decided = ?, decided_by = ? WHERE id = ? AND status = 'pending'").run(ok ? "ok" : "rejected", reason, now, by, d.id);
  if (!r.changes) return fail(409, "Эту оплату уже обработали");
  const p = db.prepare("SELECT p.*, u.nick, u.sub_until FROM payments p JOIN users u ON u.id = p.user_id WHERE p.id = ?").get(d.id) as {
    user_id: number;
    months: number;
    amount: number;
    cur: string;
    nick: string;
    sub_until: number;
  };
  if (ok) {
    const from = new Date(Math.max(now, p.sub_until || 0));
    from.setMonth(from.getMonth() + p.months);
    db.prepare("UPDATE users SET sub_until = ? WHERE id = ?").run(from.getTime(), p.user_id);
  }
  logAction(by, `${ok ? "Подтвердил(а)" : "Отклонил(а)"} оплату ${p.amount}${p.cur === "USD" ? " $" : " ₽"} от ${p.nick}`);
  return json({ ok: true });
}
