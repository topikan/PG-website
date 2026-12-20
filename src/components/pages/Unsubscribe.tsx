"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

// Отписка по ссылке из письма: человек сам нажимает кнопку (сканеры почты ссылку только открывают)
const WHAT: Record<string, string> = {
  followed: "о новых главах в проектах, за которыми вы следите",
  subEnd: "о скором окончании платной подписки",
};

export default function Unsubscribe() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "done" | "bad">("idle");
  useEffect(() => setQ(new URLSearchParams(window.location.search)), []);
  const kind = q?.get("k") || "";
  const valid = !!q && !!WHAT[kind] && !!q.get("u") && !!q.get("t");
  const go = async () => {
    if (!q) return;
    setState("busy");
    const r = await fetch(`/api/unsubscribe/?${q.toString()}`, { method: "POST" }).catch(() => null);
    setState(r?.ok ? "done" : "bad");
  };
  return (
    <div className="container page unsub">
      <h1 className="page__title">Отписка от писем</h1>
      <div className="unsub__box">
        {!q ? null : !valid || state === "bad" ? (
          <p>Ссылка для отписки неверная или устарела. Уведомления можно выключить в личном кабинете, во вкладке &quot;Настройки&quot;.</p>
        ) : state === "done" ? (
          <p>Готово: письма {WHAT[kind]} больше не придут. Включить их снова можно в личном кабинете, во вкладке &quot;Настройки&quot;.</p>
        ) : (
          <>
            <p>Больше не присылать письма {WHAT[kind]}?</p>
            <button className="btn btn--red" onClick={go} disabled={state === "busy"}>
              Отписаться
            </button>
          </>
        )}
        <p className="unsub__back">
          <Link href="/">На главную</Link>
        </p>
      </div>
    </div>
  );
}
