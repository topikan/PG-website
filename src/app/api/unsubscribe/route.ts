import type { NextRequest } from "next/server";
import { fail, json } from "@/server/http";
import { checkUnsub, doUnsub } from "@/server/notify";

/*
  Отписка от уведомлений по подписанной ссылке из письма — без входа в аккаунт.
  POST: кнопка на странице /unsubscribe/ и «отписаться в один клик» почтовых сервисов (RFC 8058).
  GET ничего не меняет: почтовые сканеры открывают ссылки сами — отписка только по нажатию.
*/
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const v = checkUnsub(q.get("u"), q.get("k"), q.get("t"));
  if (!v) return fail(400, "Ссылка для отписки неверная или устарела");
  if (!doUnsub(v.uid, v.kind)) return fail(404, "Аккаунт не найден");
  return json({ ok: true, kind: v.kind });
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  return json({ ok: !!checkUnsub(q.get("u"), q.get("k"), q.get("t")) });
}
