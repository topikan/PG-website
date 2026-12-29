"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

type Two = { on: boolean; backupLeft: number; linked: boolean; codes?: string[]; ticket?: string; sent?: boolean };
type Op = "on" | "off" | "codes";

// Вход в админку в два шага: пароль + код из Telegram. Каждый включает себе сам
export function TwofaBox({ chats }: { chats: number }) {
  const [s, setS] = useState<Two | null>(null);
  const [ask, setAsk] = useState<{ op: Op; ticket: string; sent: boolean } | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void api<Two>("admin/twofa/").then((r) => r.ok && setS(r.data));
  }, [chats]);
  if (!s) return null;
  const send = async (op: Op) => {
    setBusy(true);
    setMsg("");
    setCodes(null);
    const r = await api<Two>("admin/twofa/", "POST", { op, step: "send" });
    setBusy(false);
    if (!r.ok) return setMsg(r.data.error || "Не получилось");
    setCode("");
    setAsk({ op, ticket: r.data.ticket!, sent: !!r.data.sent });
  };
  return (
    <div className="drive__box">
      <div className="gifts__h">Вход с кодом: {s.on ? "включён" : "выключен"}</div>
      <p className="drive__muted">
        После пароля сайт спросит код, который придёт вам в Telegram от бота уведомлений. Чужой человек не войдёт, даже если узнает пароль. Каждый включает это для своей учётки.
        {s.on && ` Запасных кодов осталось: ${s.backupLeft}.`}
      </p>
      {!s.on && !s.linked && <p className="drive__muted">Сначала привяжите свой Telegram, кнопка выше.</p>}
      {codes && (
        <div role="status">
          <p>
            <b>Сохраните запасные коды сейчас, больше они не покажутся.</b> Каждый работает один раз. Они нужны, если Telegram недоступен.
          </p>
          <pre className="tg__codes">{codes.join("\n")}</pre>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigator.clipboard?.writeText(codes.join("\n")).then(() => setMsg("Коды скопированы"))}>
            Скопировать коды
          </button>
        </div>
      )}
      {ask ? (
        <form
          className="drive__link"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const r = await api<Two>("admin/twofa/", "POST", { op: ask.op, ticket: ask.ticket, code });
            setBusy(false);
            if (!r.ok) return setMsg(r.data.error || "Не получилось");
            setS(r.data);
            setCodes(r.data.codes || null);
            setMsg(ask.op === "off" ? "Вход с кодом выключен" : ask.op === "on" ? "Вход с кодом включён. На других устройствах нужно войти заново." : "Старые запасные коды больше не работают");
            setAsk(null);
          }}
        >
          <input placeholder={ask.sent ? "Код из Telegram" : "Запасной код"} aria-label="Код" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" maxLength={20} autoFocus required />
          <button className="btn btn--red btn--sm" disabled={busy}>
            Подтвердить
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => (setAsk(null), setMsg(""))}>
            Отмена
          </button>
        </form>
      ) : (
        <div className="gifts__row">
          {!s.on ? (
            <button className="btn btn--red btn--sm" disabled={busy || !s.linked} onClick={() => send("on")}>
              Включить
            </button>
          ) : (
            <>
              <button className="btn btn--ghost btn--sm" disabled={busy} onClick={() => send("codes")}>
                Новые запасные коды
              </button>
              <button className="btn btn--ghost btn--sm" disabled={busy} onClick={() => send("off")}>
                Выключить
              </button>
            </>
          )}
        </div>
      )}
      {msg && <p className="gifts__msg">{msg}</p>}
    </div>
  );
}

type Cp = { hasToken: boolean; bot: string | null; chats: { id: number; name: string }[]; hasPass: boolean; last: string | null; error: string | null; url?: string; pass?: string };

// Копии сайта: рабочая (для правок) и данные под паролем (для восстановления) — скачать здесь или получать в отдельном боте
export function CopyBox() {
  const [s, setS] = useState<Cp | null>(null);
  const [tok, setTok] = useState("");
  const [link, setLink] = useState("");
  const [pass, setPass] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api<Cp>("admin/copy/").then((r) => (r.ok ? (setS(r.data), r.data) : null)), []);
  useEffect(() => {
    void load();
  }, [load]);
  const n = s?.chats.length ?? 0;
  useEffect(() => {
    if (!link) return;
    const t = setInterval(async () => {
      const d = await load();
      if (d && d.chats.length > n) {
        setLink("");
        setMsg("Telegram привязан");
      }
    }, 3000);
    const stop = setTimeout(() => setLink(""), 15 * 60000);
    return () => {
      clearInterval(t);
      clearTimeout(stop);
    };
  }, [link, load, n]);
  if (!s) return null;
  const cmd = async (b: Record<string, unknown>, ok = "") => {
    setBusy(true);
    const r = await api<Cp>("admin/copy/", "POST", b);
    setBusy(false);
    setMsg(r.ok ? ok : r.data.error || "Не получилось");
    if (r.ok) setS(r.data);
    return r;
  };
  return (
    <div className="drive__box">
      <div className="gifts__h">Копии сайта</div>
      <p className="drive__muted">
        <b>Рабочая копия</b>: код, тексты и настройки, чтобы править сайт у себя на компьютере. Людей, чеков, ключей и реквизитов в ней нет.
      </p>
      <p className="drive__muted">
        <b>База и оплаты</b>: все люди, подписки, оплаты, чеки и тексты глав. Нужна, если пропадёт сервер. Архив под паролем, бот присылает его сам каждую ночь.
        {s.hasPass && s.hasToken && ` Последняя отправка: ${s.last ? s.last.split("-").reverse().join(".") : "ещё не было"}.`}
        {s.error && ` Ошибка: ${s.error}. Сайт попробует снова.`}
      </p>
      <div className="gifts__row">
        <a className="btn btn--ghost btn--sm" href="/api/admin/copy/?file=1" download>
          Скачать рабочую копию
        </a>
        {s.hasPass && (
          <a className="btn btn--ghost btn--sm" href="/api/admin/copy/?file=data" download>
            Скачать базу и оплаты
          </a>
        )}
        <button
          className={`btn btn--sm ${s.hasPass ? "btn--ghost" : "btn--red"}`}
          disabled={busy}
          onClick={async () => {
            if (s.hasPass && !confirm("Создать новый пароль? Старые архивы будут открываться только прежним паролем.")) return;
            const r = await cmd({ op: "pass" });
            if (r.ok && r.data.pass) setPass(r.data.pass);
          }}
        >
          {s.hasPass ? "Новый пароль для базы" : "Создать пароль для базы"}
        </button>
        {s.hasToken && (
          <>
            <button
              className="btn btn--red btn--sm"
              disabled={busy}
              onClick={async () => {
                const r = await cmd({ op: "link" });
                if (!r.ok || !r.data.url) return;
                setLink(r.data.url);
                window.open(r.data.url, "_blank", "noopener");
              }}
            >
              Привязать мой Telegram
            </button>
            <button className="btn btn--ghost btn--sm" disabled={busy} onClick={() => confirm("Отключить бота с копией сайта?") && cmd({ op: "forget" }, "Бот отключён")}>
              Отключить бота
            </button>
          </>
        )}
      </div>
      {pass && (
        <div role="status">
          <p>
            <b>Сохраните пароль сейчас, больше он не покажется.</b> Храните его не на сервере и не рядом с архивом: без него базу не открыть. Архив открывается через 7-Zip или WinRAR.
          </p>
          <pre className="tg__codes tg__codes--one">{pass}</pre>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigator.clipboard?.writeText(pass).then(() => setMsg("Пароль скопирован"))}>
            Скопировать пароль
          </button>
        </div>
      )}
      {!s.hasToken ? (
        <form
          className="drive__link"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await cmd({ op: "token", token: tok }, "Бот подключён. Теперь привяжите свой Telegram.");
            if (r.ok) setTok("");
          }}
        >
          <input type="password" autoComplete="off" placeholder="Токен нового бота от @BotFather" value={tok} onChange={(e) => setTok(e.target.value)} required />
          <button className="btn btn--red btn--sm" disabled={busy}>
            Сохранить
          </button>
        </form>
      ) : (
        <>
          <p>
            Бот: <b>@{s.bot}</b>
            {!s.chats.length && <span className="drive__muted"> · пока никто не привязан</span>}
          </p>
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
        </>
      )}
      {link && (
        <div role="status">
          <p className="drive__muted">
            Откроется бот, нажмите в нём &quot;Старт&quot;. Если бот не ответил &quot;чат привязан&quot;, скопируйте код и пришлите ему обычным сообщением. Код одноразовый, действует 15
            минут.{" "}
            <a href={link} target="_blank" rel="noopener noreferrer">
              Открыть бота ещё раз
            </a>
          </p>
          <pre className="tg__codes tg__codes--one">{link.split("start=")[1]}</pre>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigator.clipboard?.writeText(link.split("start=")[1]).then(() => setMsg("Код скопирован"))}>
            Скопировать код
          </button>
        </div>
      )}
      {msg && <p className="gifts__msg">{msg}</p>}
    </div>
  );
}
