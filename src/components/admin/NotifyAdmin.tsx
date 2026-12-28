"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { CopyBox, TwofaBox } from "./SecurityBoxes";

/*
  Уведомления: Telegram-бот о новых комментариях (для автора) и сводка по push-уведомлениям читателей.
*/
type S = {
  bot: string | null;
  fromEnv: boolean;
  hasToken: boolean;
  chats: { id: number; name: string; who: string | null }[];
  relay: string | null;
  relayScript: string;
  queue: number;
  push: { devices: number; people: number };
  url?: string;
};

export default function NotifyAdmin() {
  const [s, setS] = useState<S | null>(null);
  const [tok, setTok] = useState("");
  const [msg, setMsg] = useState("");
  const [bad, setBad] = useState(false);
  const [at, setAt] = useState<"bot" | "relay">("bot"); // где показать сообщение
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const [relayUrl, setRelayUrl] = useState("");
  const [showScript, setShowScript] = useState(false);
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
          setBad(false);
          setAt("bot");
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
    setBad(!r.ok);
    setAt(b.op === "relay" ? "relay" : "bot");
    if (r.ok) setS((prev) => ({ ...prev!, ...r.data, push: r.data.push || prev!.push }));
    return r;
  };
  if (!s) return <p className="adm__empty">Загрузка…</p>;
  return (
    <section className="cab__sec gifts">
      <div className="adm__head">
        <h2 className="cab__h">Уведомления</h2>
      </div>

      <div className="drive__box">
        <div className="gifts__h">Telegram-бот администраторов</div>
        <p className="drive__muted">
          Присылает новые комментарии и жалобы (с кнопками &quot;Скрыть&quot;, &quot;Изменить&quot;, &quot;Удалить&quot;, &quot;Бан&quot;), новые оплаты (с кнопками
          &quot;Подтвердить&quot; / &quot;Отклонить&quot;), новые регистрации и сводку за сутки в 21:00 по Москве. Автор и Алиса привязывают каждый свой Telegram, войдя
          в админку под своей учёткой: под сообщением у обоих видно, кто и что сделал.
        </p>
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
                    {c.name}
                    <span className="drive__muted">{c.who ? ` — ${c.who}` : " — не привязан к учётке, кнопки не работают: привяжите заново"}</span>{" "}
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
              {s.chats.length > 0 && (
                <button className="btn btn--ghost btn--sm" disabled={busy} onClick={() => cmd({ op: "summary" }, "Сводка отправлена")}>
                  Прислать сводку сейчас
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
        {msg && at === "bot" && <p className={`gifts__msg ${bad ? "is-bad" : ""}`}>{msg}</p>}
      </div>

      <TwofaBox chats={s.chats.length} />
      <CopyBox />

      <div className="drive__box">
        <div className="gifts__h">Обход блокировок: реле через Google</div>
        {s.relay ? (
          <>
            <p>
              <b>Включено.</b> Запросы к Telegram идут через Google: <span className="drive__muted">{s.relay}</span>
            </p>
            <button className="btn btn--ghost btn--sm" disabled={busy} onClick={() => confirm("Выключить реле? Сайт будет обращаться к Telegram напрямую.") && cmd({ op: "relay", url: "" }, "Реле выключено")}>
              Выключить реле
            </button>
            <p className="drive__muted">
              Если бот с копией сайта пишет, что реле не умеет передавать файлы, обновите скрипт: скопируйте его здесь, откройте свой проект на script.google.com, замените весь
              текст и сохраните. Потом &quot;Начать развёртывание&quot; → &quot;Управление развёртываниями&quot; → карандаш → версия &quot;Новая версия&quot; →
              &quot;Развернуть&quot;. Адрес останется прежним.
            </p>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigator.clipboard?.writeText(s.relayScript).then(() => (setMsg("Скрипт скопирован"), setBad(false), setAt("relay")))}>
              Скопировать новый скрипт
            </button>
          </>
        ) : (
          <>
            <p className="drive__muted">
              Нужно, если бот не отвечает или &quot;Проверить&quot; пишет &quot;Не удалось связаться с Telegram&quot;. Бесплатно, нужен только Google-аккаунт. 1) Откройте
              script.google.com → &quot;Создать проект&quot;. 2) Сотрите всё в редакторе и вставьте скрипт ниже. 3) Выберите функцию &quot;test&quot; и нажмите
              &quot;Выполнить&quot; — Google попросит разрешение, разрешите. 4) &quot;Начать развёртывание&quot; → &quot;Новое развёртывание&quot; → тип &quot;Веб-приложение&quot;,
              &quot;Запуск от имени&quot;: я, &quot;У кого есть доступ&quot;: все → &quot;Начать развёртывание&quot;. 5) Скопируйте &quot;URL веб-приложения&quot; (заканчивается на
              /exec) и вставьте сюда.
            </p>
            <button type="button" className="btn btn--ghost btn--sm tg__toggle" onClick={() => setShowScript(!showScript)}>
              {showScript ? "Скрыть скрипт" : "Показать скрипт"}
            </button>
            {showScript && (
              <>
                <textarea className="tg__script" readOnly rows={14} value={s.relayScript} onFocus={(e) => e.target.select()} />
                <button type="button" className="btn btn--ghost btn--sm tg__toggle" onClick={() => navigator.clipboard?.writeText(s.relayScript).then(() => (setMsg("Скрипт скопирован"), setBad(false), setAt("relay")))}>
                  Скопировать скрипт
                </button>
              </>
            )}
            <form
              className="drive__link"
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await cmd({ op: "relay", url: relayUrl }, "Реле работает");
                if (r.ok) setRelayUrl("");
              }}
            >
              <input type="url" placeholder="https://script.google.com/macros/s/…/exec" value={relayUrl} onChange={(e) => setRelayUrl(e.target.value)} required />
              <button className="btn btn--red btn--sm" disabled={busy}>
                Включить
              </button>
            </form>
          </>
        )}
        {msg && at === "relay" && <p className={`gifts__msg ${bad ? "is-bad" : ""}`}>{msg}</p>}
      </div>

      <div className="drive__box">
        <div className="gifts__h">Push-уведомления читателей</div>
        <p className="drive__muted">
          Читатели включают их в кабинете (&quot;Настройки&quot;). Приходят: новые главы (в книгах, за которыми следят), новые книги, новости, благодарности и товары — по тем
          галочкам, что у человека включены. Бесплатно и без лимита.
        </p>
        <p>
          Включено у {s.push?.people ?? 0} чел. на {s.push?.devices ?? 0} устр.
        </p>
      </div>
    </section>
  );
}
