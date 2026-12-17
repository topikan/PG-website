"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAccount } from "../RoleProvider";
import { IconCheck, IconMail } from "../Icons";

/*
  Кнопка «Подтвердить создание аккаунта» из письма ведёт сюда (/confirm/?t=…).
  Подтверждение отправляется отдельным запросом со страницы — почтовые сервисы, которые сами
  открывают ссылки из писем для проверки, не «съедят» одноразовую ссылку.
*/
export default function ConfirmLink() {
  const { refresh, ready } = useAccount();
  const [state, setState] = useState<"wait" | "ok" | "bad">("wait");
  const [msg, setMsg] = useState("");
  const done = useRef(false);
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    const q = new URLSearchParams(window.location.search);
    const t = q.get("t");
    if (!t || !/^[A-Za-z0-9_-]{20,100}$/.test(t)) {
      setState("bad");
      setMsg(
        "Ссылка неполная. Откройте её из письма ещё раз или введите код на сайте.",
      );
      return;
    }
    // убираем одноразовый токен из адресной строки и истории
    history.replaceState(null, "", window.location.pathname);
    api("auth/confirm/", "POST", { token: t, email: q.get("e") === "1" }).then(
      async (r) => {
        if (r.ok) {
          await refresh();
          setState("ok");
        } else {
          setState("bad");
          setMsg(r.data.error || "Не удалось подтвердить");
        }
      },
    );
  }, [ready, refresh]);

  return (
    <div className="container page auth-page">
      <div className="auth-card">
        <h1 className="auth-card__title">Подтверждение почты</h1>
        <div className="auth auth--sent">
          {state === "wait" && <div className="auth__skeleton" aria-hidden />}
          {state === "ok" && (
            <>
              <IconCheck size={40} className="auth__icon" />
              <h2>Почта подтверждена</h2>
              <p>
                Аккаунт готов: теперь можно комментировать, ставить лайки и
                оформить платную подписку.
              </p>
              <Link href="/" className="btn btn--red">
                К произведениям
              </Link>
              <Link href="/account/" className="btn btn--ghost">
                Личный кабинет
              </Link>
            </>
          )}
          {state === "bad" && (
            <>
              <IconMail size={40} className="auth__icon" />
              <h2>Не получилось</h2>
              <p>{msg}</p>
              <Link href="/account/" className="btn btn--ghost">
                Ввести код в личном кабинете
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
