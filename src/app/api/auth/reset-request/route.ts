import type { NextRequest } from "next/server";
import { clientIp } from "@/server/auth";
import { fail, guardOrigin, json, readJson } from "@/server/http";
import { limited } from "@/server/limit";
import { sendLater, sendReset } from "@/server/mail";
import { newCode, normEmail, userByEmail } from "@/server/users";

export const dynamic = "force-dynamic";

// Сброс пароля: ответ всегда одинаковый — по нему нельзя узнать, есть ли такая почта на сайте
export async function POST(req: NextRequest) {
  const bad = guardOrigin(req);
  if (bad) return bad;
  const body = await readJson(req, 2048);
  if (!body.ok) return body.res;
  const email = normEmail((body.data as Record<string, unknown>)?.email);
  if (!email) return fail(400, "Проверьте адрес почты");
  if (limited(`reset-ip:${clientIp(req)}`, 10, 3600000)) return fail(429, "Слишком много запросов. Попробуйте через час.");
  const u = userByEmail(email);
  if (u && !u.blocked && !limited(`reset:${u.id}`, 3, 3600000)) {
    const { code, link } = newCode(u.id, "reset");
    sendLater(sendReset(u.email, u.nick, code, link)); // ответ одинаковый и одинаково быстрый — есть такая почта или нет
  }
  return json({ ok: true });
}
