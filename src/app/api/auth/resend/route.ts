import type { NextRequest } from "next/server";
import { fail, guardUser, json } from "@/server/http";
import { limited } from "@/server/limit";
import { sendConfirm } from "@/server/mail";
import { newCode } from "@/server/users";

export const dynamic = "force-dynamic";

// Ещё раз прислать письмо с кодом: не чаще раза в минуту и 5 раз в час
export async function POST(req: NextRequest) {
  const g = guardUser(req, { write: true });
  if (!g.ok) return g.res;
  if (g.user.confirmed) return json({ ok: true, already: true });
  if (limited(`resend1:${g.user.id}`, 1, 60000)) return fail(429, "Письмо уже отправлено — подождите минуту");
  if (limited(`resend:${g.user.id}`, 5, 3600000)) return fail(429, "Слишком много писем — попробуйте через час");
  const { code, link } = newCode(g.user.id, "confirm");
  const sent = await sendConfirm(g.user.email, g.user.nick, code, link);
  return sent ? json({ ok: true }) : fail(503, "Не удалось отправить письмо. Попробуйте позже.");
}
