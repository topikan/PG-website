"use client";

import { subFrom, type SubFrom } from "@/lib/gate";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  isUsd,
  methods,
  money,
  months,
  plans,
  RUB_DEFAULT,
  rub,
  usd,
  type Method,
} from "@/data/payment";
import { isLifetime } from "@/data/payment";
import { adminRequisites } from "@/lib/adminData";
import { priceFor, prices, sitePages, usdText, useSiteVersion, withPrices } from "@/lib/site";
import Rich from "../Rich";
import Points from "./Points";
import { useAccount, type Payment, type PayMethod } from "../RoleProvider";
import { api } from "@/lib/api";
import {
  IconCard,
  IconGlobe,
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
  tg: <IconGlobe size={22} />,
  crypto: <IconCoin size={22} />,
};
export const methodName = (m: PayMethod) =>
  methods.find((x) => x.id === m)?.title || m;

export default function Subscribe() {
  useSiteVersion();
  const txt = sitePages().sub;
  const { role } = useAccount();

  return (
    <div className="container page subpage">
      {/* ПК: слева — текст, аккаунт/оплата и частые вопросы, справа — таблица доступа. Телефон: всё по очереди */}
      <section className="subhero sublayout">
        <div className="subhero__text">
          <div className="subhero__kicker">Подписка</div>
          <h1 className="subhero__title">
            {txt.title}
            <span>{usdText(prices().month)} в месяц</span>
          </h1>
          <ul className="subhero__perks">
            {txt.perks
              .filter((t) => t.trim())
              .map((t, i) => (
                <li key={i}>{withPrices(t)}</li>
              ))}
          </ul>
          {/* телефон: таблица длинная — сразу к оформлению */}
          <button className="btn btn--red subhero__go" onClick={() => document.querySelector(".sublayout__main")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
            {role === "subscriber" ? "Продлить" : "Оформить"}
          </button>
        </div>
        <div className="sublayout__table">
          <Compare />
        </div>
        <div className="sublayout__main">
          <SubscribeFlow />
          {txt.faq.length > 0 && (
            <section className="subfaq">
              <h2 className="subfaq__title">Частые вопросы</h2>
              <SubFaq items={txt.faq} />
            </section>
          )}
        </div>
      </section>
    </div>
  );
}


// Оформление/продление: статус, заявки на проверке, выбор срока и способа. На странице «Подписка».
export function SubscribeFlow() {
  const { ready, account, role, payments } = useAccount();
  const pending = payments.filter((p) => p.status === "pending");
  const sub = role === "subscriber";
  return (
    <>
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
          {sub && isLifetime(account.subUntil) ? (
            <div className="substatus">
              <IconCheck size={20} />
              <span>
                У вас <b>подписка навсегда</b> — продлевать не нужно.
              </span>
            </div>
          ) : sub && account.subUntil && (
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
          {!isLifetime(account.subUntil) && <Wizard renew={sub} hasPending={pending.length > 0} />}
        </>
      )}

    </>
  );
}

// Таблица "кому что доступно" — по таблице автора (21.12.2026): плюсы и минусы
function Compare() {
  const rows: [string, string, string, string][] = [
    ["Начало бесплатных произведений для ознакомления (текст (только ЕСЗ), аудио, видео)", "+", "+", "+"],
    ["Все бесплатные произведения целиком (изображения, текст, аудио, видео)", "−", "+", "+"],
    ["Все эксклюзивные произведения целиком (изображения, текст, аудио, видео)", "−", "−", "+"],
    ["Комментарии (читать, писать)", "−", "+", "+"],
    ["Лайки (ставить, убирать)", "−", "+", "+"],
    ["Звезда платного подписчика на аватарке", "−", "−", "+"],
    ["Отправка разовых донатов автору", "+", "+", "+"],
    ["Участие в ежемесячном розыгрыше платной подписки", "−", "+", "+"],
    ["Участие во всех конкурсах на сайте", "−", "+", "+"],
    ["Пользование магазином сайта", "+", "+", "+"],
    ["Отображение аккаунта в колонке персональных благодарностей за платную подписку", "−", "−", "+"],
  ];
  const head: [string, string][] = [
    ["Гость сайта", "незарегистрированный пользователь"],
    ["Зарегистрированный пользователь", "бесплатная регистрация"],
    ["Платный подписчик", "на месяц или на год"],
  ];
  return (
    <div className="compare" role="table" aria-label="Что кому доступно">
      <div className="compare__row compare__row--head" role="row">
        <span role="columnheader" />
        {head.map(([t, sub], i) => (
          <span role="columnheader" key={t} className={i === 2 ? "is-sub" : ""}>
            {t}
            <small className="compare__sub">({sub})</small>
          </span>
        ))}
      </div>
      {rows.map((r) => (
        <div className="compare__row" role="row" key={r[0]}>
          {r.map((c, i) => (
            <span
              key={i}
              role={i ? "cell" : "rowheader"}
              className={`${i ? "compare__mark" : ""} ${i === 3 ? "is-sub" : c === "−" ? "is-no" : ""}`}
              aria-label={i ? (c === "+" ? "доступно" : "недоступно") : undefined}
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

const PAY_KEY = "pg-pay";
function readPay(): { n: number; m: string; paid: boolean } | null {
  try {
    const v = JSON.parse(localStorage.getItem(PAY_KEY) || "null");
    return v && plans.some((p) => p.months === v.n) && Date.now() - v.t < DAY ? { n: v.n, m: String(v.m), paid: v.paid === true } : null;
  } catch {
    return null;
  }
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
  const kept = useRef(false);
  const plan = plans.find((p) => p.months === n) || plans[0];
  const [m, setM] = useState<Method>(methods[0]);
  const [open, setOpen] = useState(!hasPending);
  const [paid, setPaid] = useState(false);
  const [sent, setSent] = useState(false);
  const [from, setFrom] = useState<SubFrom | null>(null);
  useEffect(() => setFrom(subFrom()), []);
  const formRef = useRef<HTMLDivElement>(null);
  // Человек уходит платить в банк или Tribute, и телефон может выгрузить страницу.
  // Поэтому срок, способ и открытую форму "Я оплатил" запоминаем (на сутки), иначе срок сбрасывался на месяц.
  useEffect(() => {
    const s = readPay();
    if (s) {
      setN(s.n);
      setM(methods.find((x) => x.id === s.m) || methods[0]);
      if (s.paid) {
        setPaid(true);
        setOpen(true);
      }
    }
    kept.current = true;
  }, []);
  useEffect(() => {
    if (!kept.current) return;
    try {
      if (sent) localStorage.removeItem(PAY_KEY);
      else localStorage.setItem(PAY_KEY, JSON.stringify({ n, m: m.id, paid, t: Date.now() }));
    } catch {}
  }, [n, m, paid, sent]);
  useSiteVersion();
  const pay = sitePages().pay;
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
  const amount = cur === "USD" ? priceFor(n) : rubFor(n);
  const sum = money(amount, cur);
  const tribute = (n === 12 && req.tributeSubYear) || req.tributeSub;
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
          уведомление. Обычно это занимает не больше 12 часов.
        </p>
        <div className="paybox__row">
          <Link href="/account/#sub" className="btn btn--ghost">
            Мои платежи
          </Link>
          <Link href={from?.href || "/"} className="btn btn--red">
            {from ? "Вернуться к книге" : "В каталог"}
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
                <span className="choice__row">
                  <span className="choice__title">{p.label}</span>
                  <span className="choice__price">{usd(priceFor(p.months))}</span>
                </span>
                <span className="choice__sub">≈ {rub(rubFor(p.months))} картой Мир или Белкарт</span>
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
          <div className="paygroups">
            {(["mir", "other"] as const).map((g) => (
              <div key={g} className="paygroup">
                <h4 className="paygroup__h">{g === "mir" ? pay.mirHead : pay.otherHead}</h4>
                <Points text={g === "mir" ? pay.subMirPoints : pay.subOtherPoints} />
                <div className="paygroup__ways" role="radiogroup" aria-label={g === "mir" ? pay.mirHead : pay.otherHead}>
                  {methods
                    .filter((x) => x.group === g)
                    .map((x) => (
                      <button
                        key={x.id}
                        type="button"
                        role="radio"
                        aria-checked={m.id === x.id}
                        className={`payway ${m.id === x.id ? "is-on" : ""}`}
                        onClick={() => setM(x)}
                      >
                        <span className="payway__ico">{methodIcon[x.id]}</span>
                        <span className="payway__txt">
                          <b>{x.title}</b>
                          <small>{x.short}</small>
                        </span>
                        <span className="payway__dot" aria-hidden />
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="step">
        <div className="step__num">3</div>
        <div className="step__body">
          <h3>
            Переведите {usd(priceFor(n))}
            {cur === "RUB" ? <small className="step__approx"> — примерно {sum}</small> : null}
          </h3>
          {m.id === "tg" ? (
            <div className="reqs guard-off">
              {tribute ? (
                <a href={tribute} target="_blank" rel="noopener noreferrer" className="sbtn sbtn--tribute reqs__tg">
                  Tribute — {n === 12 ? "на год" : "на месяц"}, {usd(priceFor(n))}
                </a>
              ) : (
                <p className="reqs__text">Ссылка на Tribute появится здесь после запуска сайта.</p>
              )}
              {tribute && n === 12 && !req.tributeSubYear && (
                <p className="reqs__text">В Tribute выберите &quot;Другая сумма&quot; (Other Amount) и впишите {usd(priceFor(12))}.</p>
              )}
            </div>
          ) : (
            m.requisite &&
            (!reqValue(m) ? (
              <p className="reqs__text">Реквизиты появятся здесь после запуска сайта.</p>
            ) : (
              <div className="reqs guard-off">
                <div className="req">
                  <span className="req__label">{m.requisite.label}</span>
                  <span className="req__value">{reqValue(m)}</span>
                  <Copy value={reqValue(m)} label={m.requisite.label} />
                </div>
                {m.id === "yoomoney" && <YooCardHint link={req.yoomoneyLink} />}
              </div>
            ))
          )}
          <div className="payimp">
            <b className="payimp__h">Важно для этого способа!</b>
            <Rich text={m.group === "mir" ? pay.subMir : pay.subTribute} />
          </div>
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
              terms={plans.map((p) => ({ months: p.months, label: p.label, price: cur === "USD" ? usd(priceFor(p.months)) : `${usd(priceFor(p.months))} (≈ ${rub(rubFor(p.months))})` }))}
              onTerm={setN}
              onSubmit={async (data) => {
                // сумму сервер считает сам — по цене и реквизитам из админки
                const r = await api("payments/", "POST", {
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
      {pay.safe && (
        <div className="paysafe">
          <Rich text={pay.safe} />
        </div>
      )}
    </div>
  );
}

// чек сжимаем до 1200 px по большей стороне, чтобы не хранить тяжёлые фото
async function shrink(file: Blob): Promise<string> {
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

// что за файл — по содержимому: телефон часто не сообщает тип или сообщает неверный
type Kind = "image/jpeg" | "image/png" | "image/webp" | "heic" | "pdf" | "";
async function kindOf(f: File): Promise<Kind> {
  const b = new Uint8Array(await f.slice(0, 16).arrayBuffer());
  const s = String.fromCharCode(...b);
  if (s.startsWith("%PDF-")) return "pdf";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (s.startsWith("\x89PNG")) return "image/png";
  if (s.startsWith("RIFF") && s.slice(8, 12) === "WEBP") return "image/webp";
  if (s.slice(4, 8) === "ftyp" && /^(hei|hev|mif|msf)/.test(s.slice(8, 12))) return "heic";
  return "";
}
const asDataUrl = (f: Blob) =>
  new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(new Error("read"));
    r.readAsDataURL(f);
  });
// встроенный браузер приложений (Telegram, ВК…): выбор файла там часто не открывается
const inApp = () => /; wv\)|Telegram|VKAndroidApp|Instagram|FBAN|FBAV/i.test(navigator.userAgent);

// что должно быть на снимке — у каждого способа своё
const shotHint: Record<PayMethod, string> = {
  card: "Снимок экрана с оплатой целиком: сумма, дата, время и печать банка. Если банк отдаёт чек файлом PDF, можно приложить сам файл.",
  yoomoney: "Снимок экрана с переводом: сумма, дата и номер операции.",
  tg: "Снимок экрана с оплатой из Tribute: сумма и дата.",
  crypto: "Снимок экрана с переводом: сумма и дата.",
};

function PaidForm({
  method,
  terms,
  onTerm,
  onSubmit,
}: {
  method: PayMethod;
  terms: { months: number; label: string; price: string }[];
  onTerm: (months: number) => void;
  onSubmit: (d: {
    months: number;
    receipt: string;
    sender: string;
    note?: string;
  }) => Promise<string | null>;
}) {
  const [sender, setSender] = useState("");
  const [term, setTerm] = useState(0); // за какой срок заплатил — человек отвечает сам, ничего не отмечено заранее
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [receipt, setReceipt] = useState<string>();
  const [appHint, setAppHint] = useState(false);
  const [err, setErr] = useState<{
    term?: string;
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
      ? "Ваш ник в Telegram, с которого платили в Tribute"
      : method === "yoomoney"
        ? "Номер кошелька ЮMoney, с которого платили"
        : "Последние 4 цифры карты, с которой платили";
  const digits = sender.replace(/\D/g, "");

  const pick = async (f?: File) => {
    if (!f) return;
    setErr((e) => ({ ...e, file: undefined }));
    const bad = (text: string) => setErr((e) => ({ ...e, file: text }));
    setBusy(true);
    try {
      const kind = await kindOf(f).catch(() => null);
      if (kind === null) return bad("Телефон не отдал этот файл. Сохраните его в галерею или в память телефона и выберите ещё раз");
      if (kind === "pdf") {
        if (f.size > 3 * 1024 * 1024) return bad("PDF больше 3 МБ. Откройте его и сделайте снимок экрана");
        return setReceipt((await asDataUrl(f)).replace(/^data:[^,]*,/, "data:application/pdf;base64,"));
      }
      if (f.size > 25 * 1024 * 1024) return bad("Файл больше 25 МБ. Сделайте снимок экрана");
      try {
        // HEIC открывает только Safari — пробуем, иначе подсказываем
        setReceipt(await shrink(kind && kind !== "heic" ? new Blob([f], { type: kind }) : f));
      } catch {
        bad(
          kind === "heic"
            ? "Это фото в формате HEIC, браузер его не открывает. Откройте фото на экране, сделайте снимок экрана и приложите его"
            : "Не удалось открыть этот файл. Подойдёт снимок экрана, фото (JPG, PNG, WebP) или PDF",
        );
      }
    } catch {
      bad("Не удалось открыть этот файл. Сделайте снимок экрана и приложите его");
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
        if (!term) return setErr({ term: "Отметьте, за какой срок вы заплатили" });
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
        if (!receipt) return setErr({ file: "Приложите снимок оплаты — без него заявка не отправится" });
        setErr({});
        setSending(true);
        const problem = await onSubmit({
          months: term,
          sender: s.slice(0, 100),
          note: note.trim().slice(0, 300) || undefined,
          receipt,
        });
        setSending(false);
        if (problem) setErr({ form: problem });
      }}
    >
      <div className={`field ${err.term ? "has-error" : ""}`}>
        <span className="field__label" id="pf-term">
          За какой срок вы заплатили?
        </span>
        <div className="choice choice--period" role="radiogroup" aria-labelledby="pf-term">
          {terms.map((t) => (
            <button
              key={t.months}
              type="button"
              role="radio"
              aria-checked={term === t.months}
              className={`choice__item ${term === t.months ? "is-on" : ""}`}
              onClick={() => {
                setTerm(t.months);
                onTerm(t.months);
                setErr((e) => ({ ...e, term: undefined }));
              }}
            >
              <span className="choice__title">{t.label}</span>
              <span className="choice__sub">{t.price}</span>
            </button>
          ))}
        </div>
        {err.term && (
          <div className="field__err" role="alert">
            {err.term}
          </div>
        )}
      </div>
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

      <div className={`field ${err.file ? "has-error" : ""}`}>
        <span className="field__label">Снимок оплаты (обязательно)</span>
        {receipt ? (
          <div className="receipt">
            {receipt.startsWith("data:application/pdf") ? (
              <span>Чек в PDF приложен</span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={receipt} alt="Чек" />
            )}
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
            onClick={() => {
              file.current?.click();
              setAppHint(inApp());
            }}
            disabled={busy}
          >
            <IconUpload size={20} /> {busy ? "Загружаю…" : "Приложить снимок или PDF"}
          </button>
        )}
        <div className="field__hint">{shotHint[method]}</div>
        {appHint && !receipt && (
          <div className="field__hint">Файл не выбирается? Откройте сайт в обычном браузере (Chrome, Safari), а не внутри приложения.</div>
        )}
        {err.file && (
          <div className="field__err" role="alert">
            {err.file}
          </div>
        )}
        <input
          ref={file}
          type="file"
          accept="image/*,application/pdf,.pdf"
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
function SubFaq({ items: SUB_FAQ }: { items: { q: string; a: string }[] }) {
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
                    <div className="faq__a">
                      <Rich text={it.a} />
                    </div>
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

// ЮMoney: можно платить и без своего кошелька — картой любого банка
export function YooCardHint({ link }: { link?: string }) {
  return (
    <div className="yoohint">
      <p>
        Нет кошелька ЮMoney? Переведите с карты любого банка: в приложении своего банка выберите перевод в ЮMoney (электронный кошелёк) и укажите номер кошелька.
        {link ? " Или оплатите картой на странице ЮMoney:" : ""}
      </p>
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--sm yoohint__btn">
          Оплатить картой любого банка ↗
        </a>
      )}
    </div>
  );
}
