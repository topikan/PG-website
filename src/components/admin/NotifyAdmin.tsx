"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

/*
  Уведомления: Telegram-бот о новых комментариях (для Павла) и сводка по push-уведомлениям читателей.
*/
type S = {
  bot: string | null;
  fromEnv: boolean;
  hasToken: boolean;
  chats: { id: number; name: string }[];
  queue: number;
  push: { devices: number; people: number };
  url?: string;
};

export default function NotifyAdmin() {
  const [s, setS] = useState<S | null>(null);
  const [tok, setTok] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const load = useCallback(async () => {
    const r = await api<S>("admin/telegram/");
    if (r.ok) setS(r.data);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  // ждём, пока человек нажмёт «Старт» в боте
  useEffect(() => {
    if (!link) return;
    const n = s?.chats.length ?? 0;
    const t = setInterval(async () => {
      const r = await api<S>("admin/telegram/");
      if (r.ok) {
        setS(r.data);
        if (r.data.chats.length > n) {
          setLink("");
          setMsg("Telegram привязан");
        }
      }
    }, 3000);
    const stop = setTimeout(() => setLink(""), 15 * 60000);
    return () => {
      clearInterval(t);
      clearTimeout(stop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link]);
  const cmd = async (b: Record<string, unknown>, ok?: string) => {
    setBusy(true);
    const r = await api<S>("admin/telegram/", "POST", b);
    setBusy(false);
    setMsg(r.ok ? ok || "" : (r.data as { error?: string }).error || "Не получилось");
    if (r.ok) setS(r.data);
    return r;
  };
  if (!s) return <p className="adm__empty">Загрузка…</p>;
  return (
    <section className="cab__sec gifts">
      <div className="adm__head">
        <h2 className="cab__h">Уведомления</h2>
      </div>

      <div className="drive__box">
        <div className="gifts__h">Новые комментарии — в Telegram</div>
        {!s.hasToken ? (
          <>
            <p className="drive__muted">
              1) Откройте в Telegram @BotFather, отправьте /newbot, придумайте имя и адрес бота (адрес должен заканчиваться на &quot;bot&quot;). 2) BotFather пришлёт
              токен — длинную строку вида 1234567890:AAH…. Скопируйте её целиком и вставьте сюда. Токен хранится только на сервере сайта.
            </p>
            <form
              className="drive__link"
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await cmd({ op: "token", token: tok }, "Бот подключён. Теперь привяжите свой Telegram.");
                if (r.ok) setTok("");
              }}
            >
              <input type="password" autoComplete="off" placeholder="Токен бота от @BotFather" value={tok} onChange={(e) => setTok(e.target.value)} required />
              <button className="btn btn--red btn--sm" disabled={busy}>
                Сохранить
              </button>
            </form>
          </>
        ) : (
          <>
            <p>
              Бот: <b>{s.bot ? `@${s.bot}` : "подключён"}</b>
              {s.queue > 0 && <span className="drive__muted"> · ждут отправки: {s.queue}</span>}
            </p>
            {s.chats.length > 0 ? (
              <ul className="tg__chats">
                {s.chats.map((c) => (
                  <li key={c.id}>
                    {c.name}{" "}
                    <button className="btn btn--ghost btn--sm" disabled={busy} onClick={() => confirm(`Отвязать ${c.name}?`) && cmd({ op: "unlink", id: c.id })}>
                      Отвязать
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="drive__muted">Пока никто не привязан — сообщения о комментариях никуда не уходят.</p>
            )}
            <div className="gifts__row">
              <button
                className="btn btn--red btn--sm"
                disabled={busy}
                onClick={async () => {
                  const r = await cmd({ op: "link" });
                  if (r.ok && r.data.url) {
                    setLink(r.data.url);
                    window.open(r.data.url, "_blank", "noopener");
                  }
                }}
              >
                Привязать мой Telegram
              </button>
              {s.chats.length > 0 && (
                <button className="btn btn--ghost btn--sm" disabled={busy} onClick={() => cmd({ op: "test" }, "Проверочное сообщение отправлено")}>
                  Проверить
                </button>
              )}
              {!s.fromEnv && (
                <button className="btn btn--ghost btn--sm" disabled={busy} onClick={() => confirm("Отключить бота? Привязанные чаты тоже удалятся.") && cmd({ op: "forget" })}>
                  Отключить бота
                </button>
              )}
            </div>
            {link && (
              <p className="drive__muted">
                Откроется бот — нажмите в нём &quot;Старт&quot;. Если не открылся, перейдите по ссылке:{" "}
                <a href={link} target="_blank" rel="noopener noreferrer">
                  {link}
                </a>{" "}
                (действует 15 минут). Ждём…
              </p>
            )}
          </>
        )}
        {msg && <p className="gifts__msg">{msg}</p>}
      </div>

      <div className="drive__box">
        <div className="gifts__h">Push-уведомления читателей</div>
        <p className="drive__muted">
          Читатели включают их в кабинете (&quot;Настройки&quot;). Приходят: новые главы (в книгах, за которыми следят), новые книги, новости, благодарности и товары — по тем
          галочкам, что у человека включены. Бесплатно и без лимита.
        </p>
        <p>
          Включено у {s.push.people} чел. на {s.push.devices} устр.
        </p>
      </div>
    </section>
  );
}
