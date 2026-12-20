import type { NextRequest } from "next/server";
import { fail, guardAdmin, json, readJson } from "@/server/http";
import { decidePayment, whoName } from "@/server/moderation";
import { tgResolved } from "@/server/telegram";

export const dynamic = "force-dynamic";

// Подтвердить или отклонить оплату (логика — в server/moderation.ts, та же для Telegram-бота)
export async function POST(req: NextRequest) {
  const g = guardAdmin(req, true);
  if (!g.ok) return g.res;
  const body = await readJson(req, 2048);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  if (typeof d.id !== "string") return fail(404, "Оплата не найдена");
  const ok = d.ok === true;
  const reason = ok ? null : typeof d.reason === "string" ? d.reason.trim().slice(0, 300) : "";
  const by = whoName(g.admin.role, g.admin.login);
  const r = decidePayment(d.id, ok, reason, by);
  if (!r.ok) return fail(r.code, r.error);
  tgResolved(`p:${d.id}`, `${ok ? "✅ Подтверждено" : "❌ Отклонено"} на сайте — ${by}`);
  return json({ ok: true });
}
