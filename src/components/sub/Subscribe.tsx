"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  isUsd,
  methods,
  money,
  months,
  plans,
  PRICE_USD,
  RUB_DEFAULT,
  rub,
  usd,
  type Method,
} from "@/data/payment";
import { adminRequisites } from "@/lib/adminData";
import { useAccount, type Payment, type PayMethod } from "../RoleProvider";
import { api } from "@/lib/api";
import {
  IconCard,
  IconCheck,
  IconCoin,
  IconCopy,
  IconTelegram,
  IconUpload,
  IconWallet,
} from "../Icons";

/*
  Страница подписки. Оплата — обычным переводом автору:
  1) срок, 2) способ, 3) реквизиты, 4) «Я оплатил» — заявка уходит на проверку.
  Подписку включает автор (или его супруга) в админке, после того как увидит перевод.
*/

const DAY = 86400000;
const date = (t: number) =>
  new Date(t)
    .toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
    })
    .replace(/ г\.$/, "");
const addMonths = (from: number, n: number) => {
  const d = new Date(from);
  d.setMonth(d.getMonth() + n);
  return d.getTime();
};

const methodIcon: Record<PayMethod, React.ReactNode> = {
  card: <IconCard size={22} />,
  yoomoney: <IconWallet size={22} />,
  tg: <IconTelegram size={22} />,
  crypto: <IconCoin size={22} />,
};
export const methodName = (m: PayMethod) =>
  methods.find((x) => x.id === m)?.title || m;

export default function Subscribe() {
  const { ready, account, role, payments } = useAccount();
  const pending = payments.filter((p) => p.status === "pending");
  const sub = role === "subscriber";

  return (
    <div className="container page subpage">
      <section className="subhero">
        <div className="subhero__text">
          <div className="subhero__kicker">Подписка</div>
          <h1 className="subhero__title">
            Всё творчество
            <span>{usd(PRICE_USD)} в месяц</span>
          </h1>
          <ul className="subhero__perks">
            <li>
              Все книги, аудиофильмы и видео целиком — уже вышедшие и новые
            </li>
            <li>Звезда подписчика у аватара в комментариях</li>
            <li>
              Без автосписаний: платите переводом, когда удобно. За 3 дня до
              конца напомним
            </li>
          </ul>
        </div>
        <Compare />
      </section>

      {!ready ? (
        <div className="auth__skeleton" aria-hidden />
      ) : !account ? (
        <div className="paybox paybox--guest">
          <h2>Сначала — аккаунт</h2>
          <p>
            Подписка привязывается к аккаунту, чтобы открыть всё на любом
            устройстве. Регистрация бесплатная и займёт минуту.
          </p>
          <div className="paybox__row">
            <Link href="/register/?next=/subscribe/" className="btn btn--red">
              Зарегистрироваться
            </Link>
            <Link href="/login/?next=/subscribe/" className="btn btn--ghost">
              У меня есть аккаунт
            </Link>
          </div>
        </div>
      ) : account.emailConfirmed === false ? (
        <div className="paybox paybox--guest">
          <h2>Подтвердите почту</h2>
          <p>
            Чтобы оформить подписку, подтвердите почту {account.email} — код
            пришёл в письме при регистрации.
          </p>
          <div className="paybox__row">
            <Link href="/account/" className="btn btn--red">
              Ввести код
            </Link>
          </div>
        </div>
      ) : (
        <>
          {sub && account.subUntil && (
            <div className="substatus">
              <IconCheck size={20} />
              <span>
                Подписка активна до <b>{date(account.subUntil)}</b>. Можно
                продлить заранее — новый срок добавится к текущему.
              </span>
            </div>
          )}
          {pending.map((p) => (
            <PendingCard key={p.id} p={p} />
          ))}
          <Wizard renew={sub} hasPending={pending.length > 0} />
        </>
      )}

      <section className="subfaq">
        <h2 className="subfaq__title">Частые вопросы</h2>
        <SubFaq />
      </section>
    </div>
  );
}

function Compare() {
  const rows: [string, string, string, string][] = [
    ["Открытые эпизоды", "✓", "✓", "✓"],
    ["Эпизоды после регистрации", "—", "✓", "✓"],
    ["Эпизоды по подписке", "—", "—", "✓"],
    ["Комментарии", "—", "✓", "✓"],
    ["Звезда подписчика", "—", "—", "✓"],
  ];
  return (
    <div className="compare" role="table" aria-label="Что даёт подписка">
      <div className="compare__row compare__row--head" role="row">
        <span role="columnheader" />
        <span role="columnheader">Гость сайта</span>
        <span role="columnheader">Зарегистрированный пользователь</span>
        <span role="columnheader" className="is-sub">
          Платный подписчик
        </span>
      </div>
      {rows.map((r) => (
        <div className="compare__row" role="row" key={r[0]}>
          {r.map((c, i) => (
            <span
              key={i}
              role={i ? "cell" : "rowheader"}
              className={i === 3 ? "is-sub" : c === "—" ? "is-no" : ""}
            >
              {c}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

function PendingCard({ p }: { p: Payment }) {
  return (
    <div className="pending">
      <div className="pending__dot" aria-hidden />
      <div className="pending__body">
        <b>Оплата на проверке</b>
        <p>
          {money(p.amount, p.cur)} за {p.months} {months(p.months)} ·{" "}
          {methodName(p.method)} · отправлено{" "}
          {new Date(p.created).toLocaleString("ru-RU", {
            day: "numeric",
            month: "long",
            hour: "2-digit",
            minute: "2-digit",
          })}
          . Обычно проверяем в течение дня — пришлём уведомление.
        </p>
      </div>
    </div>
  );
}

function Copy({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={`copy ${done ? "is-done" : ""}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value.replace(/\s/g, ""));
        } catch {
          // старые браузеры: выделяем текст, чтобы скопировать вручную
        }
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
      aria-label={`Скопировать: ${label}`}
    >
      {done ? <IconCheck size={16} /> : <IconCopy size={16} />}
      <span className="copy__txt">{done ? "Скопировано" : "Копировать"}</span>
    </button>
  );
}

function Wizard({
  renew,
  hasPending,
}: {
  renew: boolean;
  hasPending: boolean;
}) {
  const { account, refresh } = useAccount();
  const [n, setN] = useState(1);
  const plan = plans.find((p) => p.months === n) || plans[0];
  const [m, setM] = useState<Method>(methods[0]);
  const [open, setOpen] = useState(!hasPending);
  const [paid, setPaid] = useState(false);
  const [sent, setSent] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const [req, setReq] = useState<ReturnType<typeof adminRequisites>>({});
  useEffect(() => setReq(adminRequisites()), []);
  // Мир и ЮMoney — в рублях (сумму задаёт автор в админке), Telegram и крипта — в долларах
  const rubFor = (months: number) => {
    const v = Math.round(
      Number(
        String((months === 12 ? req.rubYear : req.rubMonth) || "").replace(
          /\s/g,
          "",
        ),
      ),
    );
    return v > 0 && v < 1_000_000 ? v : RUB_DEFAULT[months];
  };
  const cur = isUsd(m.id) ? "USD" : "RUB";
  const amount = cur === "USD" ? plan.usd : rubFor(n);
  const sum = money(amount, cur);
  const reqValue = (x: Method) =>
    (x.id === "card" && req.card) ||
    (x.id === "yoomoney" && req.yoomoney) ||
    "";
  const until = addMonths(Math.max(Date.now(), account?.subUntil || 0), n);

  useEffect(() => {
    if (paid)
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [paid]);

  if (sent)
    return (
      <div className="paybox paybox--done">
        <div className="paybox__ok">
          <IconCheck size={30} />
        </div>
        <h2>Заявка отправлена</h2>
        <p>
          Как только автор увидит перевод, подписка включится — пришлём
          уведомление. Обычно это занимает до суток.
        </p>
        <div className="paybox__row">
          <Link href="/account/#sub" className="btn btn--ghost">
            Мои платежи
          </Link>
          <Link href="/" className="btn btn--red">
            В каталог
          </Link>
        </div>
      </div>
    );

  if (!open)
    return (
      <button
        className="btn btn--ghost subpage__more"
        onClick={() => setOpen(true)}
      >
        Оплатить ещё
      </button>
    );

  return (
    <div className="paybox">
      <h2>
        {renew ? "Продлить платную подписку" : "Оформить платную подписку"}
      </h2>

      <div className="step">
        <div className="step__num">1</div>
        <div className="step__body">
          <h3>Срок</h3>
          <div
            className="choice choice--period"
            role="radiogroup"
            aria-label="Срок подписки"
          >
            {plans.map((p) => (
              <button
                key={p.months}
                type="button"
                role="radio"
                aria-checked={n === p.months}
                className={`choice__item ${n === p.months ? "is-on" : ""}`}
                onClick={() => setN(p.months)}
              >
                <span className="choice__title">{p.label}</span>
                <span className="choice__price">{usd(p.usd)}</span>
                <span className="choice__sub">
                  или {rub(rubFor(p.months))} картой Мир / ЮMoney
                </span>
              </button>
            ))}
          </div>
          <p className="step__hint">
            Подписка будет действовать до {date(until)}.
          </p>
        </div>
      </div>

      <div className="step">
        <div className="step__num">2</div>
        <div className="step__body">
          <h3>Способ оплаты</h3>
          <div
            className="choice choice--method"
            role="radiogroup"
            aria-label="Способ оплаты"
          >
            {methods.map((x) => (
              <button
                key={x.id}
                type="button"
                role="radio"
                aria-checked={m.id === x.id}
                disabled={x.soon}
                className={`choice__item ${m.id === x.id ? "is-on" : ""}`}
                onClick={() => setM(x)}
              >
                <span className="choice__icon">{methodIcon[x.id]}</span>
                <span className="choice__title">{x.title}</span>
                <span className="choice__sub">
                  {x.soon ? "Скоро" : x.where}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="step">
        <div className="step__num">3</div>
        <div className="step__body">
          <h3>Переведите {sum}</h3>
          {m.id === "tg" ? (
            <div className="reqs guard-off">
              <p className="reqs__text">
                Откройте донат-бота автора в Telegram и отправьте донат на сумму{" "}
                <b>{sum}</b> (или эквивалент в другой валюте). Затем укажите
                ниже ник Telegram, с которого отправили донат.
              </p>
              {req.donateBot && /^https:\/\/t\.me\//.test(req.donateBot) ? (
                <a
                  href={req.donateBot}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sbtn sbtn--tg reqs__tg"
                >
                  <IconTelegram size={20} /> Открыть донат-бота
                </a>
              ) : (
                <button
                  type="button"
                  className="sbtn sbtn--tg reqs__tg"
                  disabled
                  title="Ссылка появится на настоящем сайте"
                >
                  <IconTelegram size={20} /> Открыть донат-бота
                </button>
              )}
            </div>
          ) : (
            m.requisite &&
            (!reqValue(m) ? (
              <p className="reqs__text">
                Реквизиты появятся здесь после запуска сайта.
              </p>
            ) : (
              <div className="reqs guard-off">
                <div className="req">
                  <span className="req__label">{m.requisite.label}</span>
                  <span className="req__value">{reqValue(m)}</span>
                  <Copy value={reqValue(m)} label={m.requisite.label} />
                </div>
                <div className="req">
                  <span className="req__label">Сумма</span>
                  <span className="req__value">{sum}</span>
                  <Copy value={String(amount)} label="сумма" />
                </div>
              </div>
            ))
          )}
          <p className="step__hint">
            Запомните, с какой карты или кошелька платите — на следующем шаге
            укажете его, и автор сверит перевод.
          </p>
        </div>
      </div>

      <div className="step" ref={formRef}>
        <div className="step__num">4</div>
        <div className="step__body">
          <h3>Сообщите об оплате</h3>
          {!paid ? (
            <button
              className="btn btn--red btn--lg"
              onClick={() => setPaid(true)}
            >
              Я оплатил
            </button>
          ) : (
            <PaidForm
              method={m.id}
              onSubmit={async (data) => {
                // сумму сервер считает сам — по цене и реквизитам из админки
                const r = await api("payments/", "POST", {
                  months: n,
                  method: m.id,
                  ...data,
                });
                if (!r.ok) return r.data.error || "Не удалось отправить заявку";
                await refresh();
                setSent(true);
                window.scrollTo({ top: 0, behavior: "smooth" });
                return null;
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

// чек сжимаем до 1200 px по большей стороне, чтобы не хранить тяжёлые фото
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error("bad"));
      i.src = url;
    });
    const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.75);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function PaidForm({
  method,
  onSubmit,
}: {
  method: PayMethod;
  onSubmit: (d: {
    sender: string;
    note?: string;
    receipt?: string;
  }) => Promise<string | null>;
}) {
  const [sender, setSender] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [receipt, setReceipt] = useState<string>();
  const [err, setErr] = useState<{
    sender?: string;
    name?: string;
    file?: string;
    form?: string;
  }>({});
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  // По просьбе автора — вместо кода: реквизиты, с которых платили. Для карты — только последние 4 цифры:
  // полный номер карты хранить на сайте нельзя (утечка = кража денег), а в банке у получателя и так видны имя и 4 последние цифры
  const senderLabel =
    method === "tg"
      ? "Ваш ник в Telegram"
      : method === "yoomoney"
        ? "Номер кошелька ЮMoney, с которого платили"
        : "Последние 4 цифры карты, с которой платили";
  const digits = sender.replace(/\D/g, "");

  const pick = async (f?: File) => {
    if (!f) return;
    setErr((e) => ({ ...e, file: undefined }));
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(f.type))
      return setErr((e) => ({
        ...e,
        file: "Нужен снимок экрана или фото: JPG, PNG, WebP",
      }));
    if (f.size > 10 * 1024 * 1024)
      return setErr((e) => ({ ...e, file: "Файл больше 10 МБ" }));
    setBusy(true);
    try {
      setReceipt(await shrink(f));
    } catch {
      setErr((e) => ({ ...e, file: "Не удалось открыть этот файл" }));
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  };

  return (
    <form
      className="auth__form paidform"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const n = name.trim().slice(0, 60);
        let s = sender.trim();
        if (method === "card") {
          if (digits.length !== 4)
            return setErr({ sender: "Нужны ровно 4 последние цифры карты" });
          if (n.length < 2)
            return setErr({
              name: "Как вас зовут в банке — так перевод найдут быстрее",
            });
          s = `${n}, карта *${digits}`;
        } else if (method === "yoomoney") {
          if (digits.length < 11 || digits.length > 20)
            return setErr({
              sender: "Номер кошелька ЮMoney — от 11 до 20 цифр",
            });
          s = `${n ? `${n}, ` : ""}кошелёк ${digits.replace(/(\d{4})(?=\d)/g, "$1 ")}`;
        } else if (s.length < 2)
          return setErr({ sender: "Напишите ник, с которого платили" });
        setSending(true);
        const problem = await onSubmit({
          sender: s.slice(0, 100),
          note: note.trim().slice(0, 300) || undefined,
          receipt,
        });
        setSending(false);
        if (problem) setErr({ form: problem });
      }}
    >
      {method !== "tg" && (
        <div className={`field ${err.name ? "has-error" : ""}`}>
          <label htmlFor="pf-name">
            Имя отправителя, как в банке
            {method === "yoomoney" ? " (по желанию)" : ""}
          </label>
          <div className="field__box">
            <input
              id="pf-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              autoComplete="name"
              aria-invalid={!!err.name}
            />
          </div>
          {err.name && (
            <div className="field__err" role="alert">
              {err.name}
            </div>
          )}
        </div>
      )}
      <div className={`field ${err.sender ? "has-error" : ""}`}>
        <label htmlFor="pf-sender">{senderLabel}</label>
        <div className="field__box">
          <input
            id="pf-sender"
            value={sender}
            onChange={(e) =>
              setSender(
                method === "tg"
                  ? e.target.value
                  : e.target.value.replace(/[^\d ]/g, ""),
              )
            }
            maxLength={method === "card" ? 4 : method === "yoomoney" ? 24 : 80}
            inputMode={method === "tg" ? "text" : "numeric"}
            placeholder={
              method === "card"
                ? "1234"
                : method === "yoomoney"
                  ? "4100 1234 5678 9012"
                  : "@ник"
            }
            autoComplete="off"
            aria-invalid={!!err.sender}
          />
        </div>
        {method === "card" && (
          <div className="field__hint">
            Полный номер карты не нужен и никогда не запрашивается — автору
            хватает имени и 4 последних цифр.
          </div>
        )}
        {err.sender && (
          <div className="field__err" role="alert">
            {err.sender}
          </div>
        )}
      </div>

      <div className="field">
        <span className="field__label">Чек или снимок экрана (по желанию)</span>
        {receipt ? (
          <div className="receipt">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={receipt} alt="Чек" />
            <button
              type="button"
              className="ways__btn"
              onClick={() => setReceipt(undefined)}
            >
              Убрать
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="drop"
            onClick={() => file.current?.click()}
            disabled={busy}
          >
            <IconUpload size={20} /> {busy ? "Загружаю…" : "Приложить чек"}
          </button>
        )}
        {err.file && (
          <div className="field__err" role="alert">
            {err.file}
          </div>
        )}
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => pick(e.target.files?.[0])}
        />
      </div>

      <div className="field">
        <label htmlFor="pf-note">Комментарий (по желанию)</label>
        <textarea
          id="pf-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={300}
          rows={2}
        />
      </div>

      {err.form && (
        <div className="field__err" role="alert">
          {err.form}
        </div>
      )}
      <button className="btn btn--red auth__submit" disabled={sending || busy}>
        {sending ? "Отправляем…" : "Отправить на проверку"}
      </button>
    </form>
  );
}

// Частые вопросы о подписке: две колонки (при раскрытии соседние вопросы не перескакивают), ответ раскрывается плавно
const SUB_FAQ = [
  {
    q: "Почему не оплата картой прямо на сайте?",
    a: "Автор принимает оплату напрямую, без посредников. Поэтому это обычный перевод: вы видите, кому платите, и ничего не списывается само.",
  },
  {
    q: "Как быстро включится подписка?",
    a: "Переводы проверяются вручную, обычно в течение дня. Как только оплата найдётся — подписка включится, а вам придёт уведомление.",
  },
  {
    q: "Как автор поймёт, что перевод мой?",
    a: "В форме «Я оплатил» вы указываете, с чего платили: имя и последние 4 цифры карты или номер кошелька ЮMoney. Автор сверяет их с переводом и включает подписку именно вашему аккаунту. Полный номер карты не нужен и никогда не запрашивается.",
  },
  {
    q: "Ошибся суммой или не помню, с какой карты платил",
    a: "Ничего страшного: приложите в форме «Я оплатил» снимок чека — по нему перевод найдут.",
  },
];

function SubFaq() {
  const [open, setOpen] = useState<Set<number>>(new Set());
  const toggle = (i: number) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });
  const half = Math.ceil(SUB_FAQ.length / 2);
  return (
    <div className="subfaq__grid">
      {[SUB_FAQ.slice(0, half), SUB_FAQ.slice(half)].map((col, c) => (
        <div className="faq__col" key={c}>
          {col.map((it, k) => {
            const i = c * half + k;
            const on = open.has(i);
            return (
              <div
                key={i}
                className={`subfaq__item faq__item ${on ? "is-open" : ""}`}
              >
                <button
                  type="button"
                  className="faq__q"
                  aria-expanded={on}
                  aria-controls={`subfaq-${i}`}
                  onClick={() => toggle(i)}
                >
                  {it.q}
                </button>
                <div
                  className="faq__wrap"
                  id={`subfaq-${i}`}
                  role="region"
                  aria-hidden={!on}
                >
                  <div className="faq__inner">
                    <p className="faq__a">{it.a}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
