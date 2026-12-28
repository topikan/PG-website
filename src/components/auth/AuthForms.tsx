"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { api } from "@/lib/api";
import { useAccount } from "../RoleProvider";
import { IconEye, IconMail } from "../Icons";

/*
  Вход, регистрация, подтверждение почты и восстановление пароля — через сервер.
  По решению автора — только почта и пароль, у каждого уникальный ник. Входа через соцсети нет.
*/

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NICK = /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u;

// куда вернуть после входа: только адреса этого сайта
export function useNext(fallback = "/account/") {
  const [next, setNext] = useState(fallback);
  useEffect(() => {
    const n = new URLSearchParams(window.location.search).get("next");
    if (n && n.startsWith("/") && !n.startsWith("//") && !n.includes("\\"))
      setNext(n);
  }, []);
  return next;
}

function Field({
  label,
  type = "text",
  value,
  onChange,
  error,
  autoComplete,
  hint,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  autoComplete?: string;
  hint?: string;
}) {
  const id = useId();
  const [show, setShow] = useState(false);
  const isPass = type === "password";
  return (
    <div className={`field ${error ? "has-error" : ""}`}>
      <label htmlFor={id}>{label}</label>
      <div className="field__box">
        <input
          id={id}
          type={isPass && show ? "text" : type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          aria-invalid={!!error}
          aria-describedby={
            error ? `${id}-err` : hint ? `${id}-hint` : undefined
          }
          maxLength={type === "email" ? 120 : 64}
          spellCheck={false}
        />
        {isPass && (
          <button
            type="button"
            className="field__eye"
            onClick={() => setShow(!show)}
            aria-label={show ? "Скрыть пароль" : "Показать пароль"}
          >
            <IconEye size={18} off={show} />
          </button>
        )}
      </div>
      {error ? (
        <div className="field__err" id={`${id}-err`} role="alert">
          {error}
        </div>
      ) : (
        hint && (
          <div className="field__hint" id={`${id}-hint`}>
            {hint}
          </div>
        )
      )}
    </div>
  );
}

function passProblem(p: string) {
  if (p.length < 8) return "Пароль — не короче 8 символов";
  if (!/\d/.test(p) || !/\p{L}/u.test(p))
    return "Добавьте в пароль и буквы, и цифры";
  return undefined;
}

export function LoginForm({
  onDone,
  onSwitch,
}: { onDone?: () => void; onSwitch?: () => void } = {}) {
  const { refresh } = useAccount();
  const router = useRouter();
  const next = useNext();
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [err, setErr] = useState<{
    email?: string;
    pass?: string;
    form?: string;
  }>({});
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: typeof err = {};
    if (!EMAIL.test(email.trim())) er.email = "Проверьте адрес почты";
    if (!pass) er.pass = "Введите пароль";
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    const r = await api("auth/login/", "POST", {
      email: email.trim(),
      password: pass,
    });
    setBusy(false);
    if (!r.ok) return setErr({ form: r.data.error || "Не удалось войти" });
    const t = (r.data as { need?: string; ticket?: string }).ticket;
    if (t) return setTicket(t); // включён вход с кодом из письма
    await enter();
  };
  const enter = async () => {
    await refresh();
    if (onDone) onDone();
    else router.push(next);
  };

  if (ticket) return <LoginCode email={email.trim()} ticket={ticket} onDone={enter} onBack={() => setTicket("")} />;

  return (
    <div className="auth">
      <form onSubmit={submit} noValidate className="auth__form">
        <Field
          label="Почта"
          type="email"
          value={email}
          onChange={setEmail}
          error={err.email}
          autoComplete="email"
        />
        <Field
          label="Пароль"
          type="password"
          value={pass}
          onChange={setPass}
          error={err.pass}
          autoComplete="current-password"
        />
        <Link href="/reset/" className="auth__link auth__forgot">
          Забыли пароль?
        </Link>
        {err.form && (
          <div className="field__err" role="alert">
            {err.form}
          </div>
        )}
        <button className="btn btn--red auth__submit" disabled={busy}>
          {busy ? "Входим…" : "Войти"}
        </button>
      </form>
      <p className="auth__switch">
        Нет аккаунта?{" "}
        {onSwitch ? (
          <button type="button" className="auth__inline" onClick={onSwitch}>
            Зарегистрироваться
          </button>
        ) : (
          <Link
            href={`/register/${next !== "/account/" ? `?next=${encodeURIComponent(next)}` : ""}`}
          >
            Зарегистрироваться
          </Link>
        )}
      </p>
    </div>
  );
}

// второй шаг входа: код из письма
function LoginCode({ email, ticket, onDone, onBack }: { email: string; ticket: string; onDone: () => Promise<void>; onBack: () => void }) {
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="auth">
      <form
        className="auth__form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr("");
          const r = await api("auth/login/code/", "POST", { ticket, code });
          if (r.ok) return onDone();
          setBusy(false);
          setErr(r.data.error || "Не удалось войти");
        }}
      >
        <p className="auth__muted">
          Мы отправили код на {email}. Он действует 15 минут. Письма нет? Проверьте папку &quot;Спам&quot;.
        </p>
        <div className={`field ${err ? "has-error" : ""}`}>
          <label htmlFor="login-code">Код из письма</label>
          <div className="field__box">
            <input id="login-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" autoFocus />
          </div>
          {err && (
            <div className="field__err" role="alert">
              {err}
            </div>
          )}
        </div>
        <button className="btn btn--red auth__submit" disabled={busy || code.length !== 6}>
          {busy ? "Проверяем…" : "Войти"}
        </button>
      </form>
      <p className="auth__switch">
        <button type="button" className="auth__inline" onClick={onBack}>
          Назад, чтобы получить новый код
        </button>
      </p>
    </div>
  );
}

export function RegisterForm({
  onDone,
  onSwitch,
}: { onDone?: () => void; onSwitch?: () => void } = {}) {
  const { account, refresh } = useAccount();
  const router = useRouter();
  const next = useNext();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState<{
    name?: string;
    email?: string;
    pass?: string;
    agree?: string;
    form?: string;
  }>({});
  const [busy, setBusy] = useState(false);

  const go = () => (onDone ? onDone() : router.push(next));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: typeof err = {};
    const n = name.trim().replace(/\s+/g, " ");
    if (n.length < 2 || n.length > 32) er.name = "Ник — от 2 до 32 символов";
    else if (!NICK.test(n))
      er.name =
        "В нике можно буквы, цифры, пробел, точку, дефис и подчёркивание";
    if (!EMAIL.test(email.trim())) er.email = "Проверьте адрес почты";
    const pp = passProblem(pass);
    if (pp) er.pass = pp;
    if (!agree) er.agree = "Нужно согласие с правилами";
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    const r = await api("auth/register/", "POST", {
      nick: n,
      email: email.trim(),
      password: pass,
      agree,
    });
    setBusy(false);
    if (!r.ok) {
      const f = r.data.fields || {};
      return setErr({
        name: f.nick,
        email: f.email,
        pass: f.password,
        agree: f.agree,
        form: Object.keys(f).length
          ? undefined
          : r.data.error || "Не удалось зарегистрироваться",
      });
    }
    await refresh();
  };

  // аккаунт создан, почта не подтверждена — экран с кодом
  if (account && account.emailConfirmed === false)
    return <ConfirmCode onDone={go} />;

  return (
    <div className="auth">
      <ul className="auth__perks">
        <li>Эпизоды, которые открываются после регистрации</li>
        <li>Комментарии ко всем произведениям</li>
        <li>Место, где остановились, сохраняется</li>
        <li>Уведомления о новых главах</li>
      </ul>
      <form onSubmit={submit} noValidate className="auth__form">
        <Field
          label="Ник"
          value={name}
          onChange={setName}
          error={err.name}
          autoComplete="nickname"
          hint="Его увидят в комментариях. У каждого свой — два одинаковых ника быть не может"
        />
        <Field
          label="Почта"
          type="email"
          value={email}
          onChange={setEmail}
          error={err.email}
          autoComplete="email"
          hint="На неё придёт письмо с кодом подтверждения"
        />
        <Field
          label="Пароль"
          type="password"
          value={pass}
          onChange={setPass}
          error={err.pass}
          autoComplete="new-password"
          hint="Не короче 8 символов, буквы и цифры"
        />
        <label className={`check ${err.agree ? "has-error" : ""}`}>
          <input
            type="checkbox"
            checked={agree}
            onChange={(e) => setAgree(e.target.checked)}
          />
          <span>
            Мне есть 16 лет, я принимаю <Link href="/terms/">пользовательское соглашение</Link> и{" "}
            <Link href="/privacy/">политику конфиденциальности</Link>
          </span>
        </label>
        {err.agree && (
          <div className="field__err" role="alert">
            {err.agree}
          </div>
        )}
        {err.form && (
          <div className="field__err" role="alert">
            {err.form}
          </div>
        )}
        <button className="btn btn--red auth__submit" disabled={busy}>
          {busy ? "Создаём аккаунт…" : "Зарегистрироваться"}
        </button>
      </form>
      <p className="auth__switch">
        Уже есть аккаунт?{" "}
        {onSwitch ? (
          <button type="button" className="auth__inline" onClick={onSwitch}>
            Войти
          </button>
        ) : (
          <Link href="/login/">Войти</Link>
        )}
      </p>
    </div>
  );
}

// Ввод кода из письма (после регистрации или в личном кабинете)
// compact — внутри плашки в личном кабинете: без большой иконки и заголовка, поле и кнопка в одну строку
export function ConfirmCode({ onDone, compact = false }: { onDone?: () => void; compact?: boolean }) {
  const { account, refresh } = useAccount();
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string>();
  const [note, setNote] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (!wait) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.replace(/\D/g, "");
    if (c.length !== 6) return setErr("Код — 6 цифр из письма");
    setBusy(true);
    const r = await api("auth/confirm/", "POST", { code: c });
    setBusy(false);
    if (!r.ok) return setErr(r.data.error || "Неверный код");
    await refresh();
    onDone?.();
  };
  const resend = async () => {
    setErr(undefined);
    const r = await api("auth/resend/", "POST", {});
    if (!r.ok) return setErr(r.data.error);
    setNote("Новое письмо отправлено. Старый код больше не действует.");
    setWait(60);
  };

  return (
    <div className={compact ? "ccode" : "auth auth--sent"}>
      {!compact && (
        <>
          <IconMail size={40} className="auth__icon" />
          <h2>Подтвердите почту</h2>
          <p>
            Мы отправили письмо с кодом на <b>{account?.email}</b>. Введите код ниже
            или нажмите в письме кнопку &quot;Подтвердить создание аккаунта&quot;.
          </p>
        </>
      )}
      <form className={compact ? "ccode__form" : "auth__form auth__code"} onSubmit={submit} noValidate>
        <div className={`field ${err ? "has-error" : ""}`}>
          <label htmlFor="confirm-code">Код из письма</label>
          <div className="field__box">
            <input
              id="confirm-code"
              value={code}
              onChange={(e) =>
                setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              className="code-input"
            />
          </div>
          {err && (
            <div className="field__err" role="alert">
              {err}
            </div>
          )}
        </div>
        <button className="btn btn--red auth__submit" disabled={busy}>
          {busy ? "Проверяем…" : "Подтвердить"}
        </button>
      </form>
      {note && <p className="auth__muted">{note}</p>}
      <p className="auth__muted">
        Письма нет? Проверьте &quot;Спам&quot;.{" "}
        <button
          type="button"
          className="auth__inline"
          onClick={resend}
          disabled={wait > 0}
        >
          {wait > 0 ? `Отправить ещё раз через ${wait} с` : "Отправить ещё раз"}
        </button>
      </p>
      {onDone && (
        <button className="btn btn--ghost" onClick={onDone}>
          Подтвержу позже
        </button>
      )}
    </div>
  );
}

// Восстановление пароля: почта → код из письма + новый пароль. Или ссылка из письма (?t=…) → только новый пароль.
export function ResetForm() {
  const { refresh } = useAccount();
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [pass, setPass] = useState("");
  const [err, setErr] = useState<{
    email?: string;
    code?: string;
    pass?: string;
    form?: string;
  }>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t");
    if (t && /^[A-Za-z0-9_-]{20,100}$/.test(t)) {
      setToken(t);
      setStep("code");
      history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  const request = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!EMAIL.test(email.trim()))
      return setErr({ email: "Проверьте адрес почты" });
    setBusy(true);
    const r = await api("auth/reset-request/", "POST", { email: email.trim() });
    setBusy(false);
    if (!r.ok) return setErr({ form: r.data.error });
    setErr({});
    setStep("code");
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: typeof err = {};
    if (!token && code.replace(/\D/g, "").length !== 6)
      er.code = "Код — 6 цифр из письма";
    const pp = passProblem(pass);
    if (pp) er.pass = pp;
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    const r = await api(
      "auth/reset/",
      "POST",
      token
        ? { token, password: pass }
        : { email: email.trim(), code, password: pass },
    );
    setBusy(false);
    if (!r.ok)
      return setErr({ form: r.data.error, pass: r.data.fields?.password });
    await refresh();
    setStep("done");
    setTimeout(() => router.push("/account/"), 1200);
  };

  if (step === "done")
    return (
      <div className="auth auth--sent">
        <h2>Пароль изменён</h2>
        <p>
          Вы вошли в аккаунт. На других устройствах нужно будет войти заново.
        </p>
      </div>
    );

  if (step === "code")
    return (
      <div className="auth">
        <p className="auth__lead">
          {token ? (
            "Придумайте новый пароль."
          ) : (
            <>
              Если аккаунт с адресом <b>{email}</b> есть, мы отправили на него
              код. Введите код и новый пароль.
            </>
          )}
        </p>
        <form className="auth__form" noValidate onSubmit={save}>
          {!token && (
            <Field
              label="Код из письма"
              value={code}
              onChange={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
              error={err.code}
              autoComplete="one-time-code"
            />
          )}
          <Field
            label="Новый пароль"
            type="password"
            value={pass}
            onChange={setPass}
            error={err.pass}
            autoComplete="new-password"
            hint="Не короче 8 символов, буквы и цифры"
          />
          {err.form && (
            <div className="field__err" role="alert">
              {err.form}
            </div>
          )}
          <button className="btn btn--red auth__submit" disabled={busy}>
            {busy ? "Сохраняем…" : "Сохранить пароль"}
          </button>
        </form>
        <p className="auth__switch">
          <Link href="/login/">← Ко входу</Link>
        </p>
      </div>
    );

  return (
    <div className="auth">
      <p className="auth__lead">
        Укажите почту, с которой регистрировались. Пришлём код, чтобы задать
        новый пароль.
      </p>
      <form className="auth__form" noValidate onSubmit={request}>
        <Field
          label="Почта"
          type="email"
          value={email}
          onChange={setEmail}
          error={err.email}
          autoComplete="email"
        />
        {err.form && (
          <div className="field__err" role="alert">
            {err.form}
          </div>
        )}
        <button className="btn btn--red auth__submit" disabled={busy}>
          {busy ? "Отправляем…" : "Прислать код"}
        </button>
      </form>
      <p className="auth__switch">
        <Link href="/login/">← Ко входу</Link>
      </p>
    </div>
  );
}
