"use client";
import { isBlocked } from "@/lib/adminData";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { demoAccount, useAccount, type LoginVia } from "../RoleProvider";
import { IconEye, IconGoogle, IconMail, IconTelegram, IconVK, IconYandex } from "../Icons";

/*
  Формы входа и регистрации, как просил автор:
  Telegram, ВКонтакте, Google, Яндекс и обычная почта с паролем.
  В прототипе ничего никуда не отправляется: аккаунт создаётся только в этом браузере.
*/

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// куда вернуть после входа: только адреса этого сайта
export function useNext(fallback = "/account/") {
  const [next, setNext] = useState(fallback);
  useEffect(() => {
    const n = new URLSearchParams(window.location.search).get("next");
    if (n && n.startsWith("/") && !n.startsWith("//") && !n.includes("\\")) setNext(n);
  }, []);
  return next;
}

function DemoNote() {
  return null;
}

export function SocialButtons({ onLogin, verb }: { onLogin: (via: LoginVia) => void; verb: string }) {
  return (
    <div className="auth__social">
      <button type="button" className="sbtn sbtn--tg" onClick={() => onLogin("tg")}>
        <IconTelegram size={20} /> {verb} через Telegram
      </button>
      <button type="button" className="sbtn sbtn--vk" onClick={() => onLogin("vk")}>
        <IconVK size={22} /> {verb} через ВКонтакте
      </button>
      <button type="button" className="sbtn sbtn--google" onClick={() => onLogin("google")}>
        <IconGoogle size={20} /> {verb} через Google
      </button>
      <button type="button" className="sbtn sbtn--ya" onClick={() => onLogin("yandex")}>
        <IconYandex size={20} /> {verb} через Яндекс
      </button>
    </div>
  );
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
          aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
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

function Divider() {
  return (
    <div className="auth__or">
      <span>или по почте</span>
    </div>
  );
}

export function LoginForm({ onDone, onSwitch }: { onDone?: () => void; onSwitch?: () => void } = {}) {
  const { saveAccount, account } = useAccount();
  const router = useRouter();
  const next = useNext();
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [err, setErr] = useState<{ email?: string; pass?: string }>({});

  const done = (via: LoginVia, extra = {}) => {
    const acc = { ...demoAccount(via, extra), subUntil: account?.subUntil };
    if (isBlocked(acc)) return setErr({ email: "Этот аккаунт заблокирован. Если это ошибка — напишите автору через «Контакты»." });
    saveAccount(acc);
    if (onDone) onDone();
    else router.push(next);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const er: typeof err = {};
    if (!EMAIL.test(email.trim())) er.email = "Проверьте адрес почты";
    if (!pass) er.pass = "Введите пароль";
    setErr(er);
    if (Object.keys(er).length) return;
    const name = email.trim().split("@")[0];
    done("email", { email: email.trim(), emailConfirmed: true, name });
  };

  return (
    <div className="auth">
      <SocialButtons verb="Войти" onLogin={(via) => done(via)} />
      <Divider />
      <form onSubmit={submit} noValidate className="auth__form">
        <Field label="Почта" type="email" value={email} onChange={setEmail} error={err.email} autoComplete="email" />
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
        <button className="btn btn--red auth__submit">Войти</button>
      </form>
      <p className="auth__switch">
        Нет аккаунта?{" "}
        {onSwitch ? (
          <button type="button" className="auth__inline" onClick={onSwitch}>
            Зарегистрироваться
          </button>
        ) : (
          <Link href={`/register/${next !== "/account/" ? `?next=${encodeURIComponent(next)}` : ""}`}>Зарегистрироваться</Link>
        )}
      </p>
      <DemoNote />
    </div>
  );
}

export function RegisterForm({ onDone, onSwitch }: { onDone?: () => void; onSwitch?: () => void } = {}) {
  const { saveAccount, account } = useAccount();
  const router = useRouter();
  const next = useNext();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState<{ name?: string; email?: string; pass?: string; agree?: string }>({});
  const [sent, setSent] = useState<string | null>(null);

  const go = () => (onDone ? onDone() : router.push(next));
  const social = (via: LoginVia) => {
    saveAccount(demoAccount(via));
    go();
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const er: typeof err = {};
    const n = name.trim().replace(/\s+/g, " ");
    if (n.length < 2) er.name = "Как к вам обращаться? Не короче 2 символов";
    if (!EMAIL.test(email.trim())) er.email = "Проверьте адрес почты";
    if (pass.length < 8) er.pass = "Пароль — не короче 8 символов";
    else if (!/\d/.test(pass) || !/\p{L}/u.test(pass)) er.pass = "Добавьте в пароль и буквы, и цифры";
    if (!agree) er.agree = "Нужно согласие с правилами";
    setErr(er);
    if (Object.keys(er).length) return;
    const acc = demoAccount("email", { name: n, email: email.trim(), emailConfirmed: false });
    if (isBlocked(acc)) return setErr({ email: "С этой почтой регистрация недоступна: аккаунт заблокирован." });
    saveAccount(acc);
    setSent(email.trim());
  };

  if (sent || (account?.via === "email" && account.emailConfirmed === false))
    return (
      <div className="auth auth--sent">
        <IconMail size={40} className="auth__icon" />
        <h2>Подтвердите почту</h2>
        <p>
          Мы отправили письмо на <b>{sent || account?.email}</b>. Откройте его и нажмите на ссылку — после этого можно
          будет комментировать. Слушать и читать можно уже сейчас.
        </p>
        <p className="auth__muted">Письма нет? Проверьте «Спам» или отправьте ещё раз через минуту.</p>
        <button
          className="btn btn--red"
          onClick={() => {
            if (account) saveAccount({ ...account, emailConfirmed: true });
            go();
          }}
        >
          Открыть письмо
        </button>
        <button className="btn btn--ghost" onClick={go}>
          Подтвержу позже
        </button>
      </div>
    );

  return (
    <div className="auth">
      <ul className="auth__perks">
        <li>Эпизоды, которые открываются после регистрации</li>
        <li>Комментарии ко всем произведениям</li>
        <li>Место, где остановились, сохраняется</li>
        <li>Уведомления о новых главах</li>
      </ul>
      <SocialButtons verb="Войти" onLogin={social} />
      <Divider />
      <form onSubmit={submit} noValidate className="auth__form">
        <Field label="Имя или ник" value={name} onChange={setName} error={err.name} autoComplete="nickname" hint="Его увидят в комментариях" />
        <Field label="Почта" type="email" value={email} onChange={setEmail} error={err.email} autoComplete="email" />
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
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>
            Согласен с <Link href="/terms/">правилами сайта</Link> и{" "}
            <Link href="/privacy/">политикой конфиденциальности</Link>
          </span>
        </label>
        {err.agree && (
          <div className="field__err" role="alert">
            {err.agree}
          </div>
        )}
        <button className="btn btn--red auth__submit">Зарегистрироваться</button>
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
      <DemoNote />
    </div>
  );
}

export function ResetForm() {
  const [email, setEmail] = useState("");
  const [err, setErr] = useState<string>();
  const [sent, setSent] = useState(false);

  if (sent)
    return (
      <div className="auth auth--sent">
        <IconMail size={40} className="auth__icon" />
        <h2>Проверьте почту</h2>
        <p>
          Если аккаунт с адресом <b>{email}</b> существует, мы отправили ссылку для нового пароля. Ссылка действует 1 час.
        </p>
        <Link href="/login/" className="btn btn--ghost">
          Вернуться ко входу
        </Link>
      </div>
    );

  return (
    <div className="auth">
      <p className="auth__lead">Укажите почту, с которой регистрировались. Пришлём ссылку, чтобы задать новый пароль.</p>
      <form
        className="auth__form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!EMAIL.test(email.trim())) return setErr("Проверьте адрес почты");
          setErr(undefined);
          setSent(true);
        }}
      >
        <Field label="Почта" type="email" value={email} onChange={setEmail} error={err} autoComplete="email" />
        <button className="btn btn--red auth__submit">Прислать ссылку</button>
      </form>
      <p className="auth__muted">Входили через Telegram или ВКонтакте? Пароль не нужен — просто нажмите эту кнопку на странице входа.</p>
      <p className="auth__switch">
        <Link href="/login/">← Ко входу</Link>
      </p>
    </div>
  );
}
