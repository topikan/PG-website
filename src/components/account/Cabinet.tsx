"use client";

import { clearHash, useAnchor } from "@/lib/anchor";
import { PLACES_EVT } from "@/lib/places";
import { pushOff, pushOn, pushState, pushTest, type PushState } from "@/lib/push";
import { daysWord, remindDays, useSiteVersion } from "@/lib/site";
import { keepPanelInView } from "@/lib/ui";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { chName, type Work } from "@/data/works";
import { findChapter as getChapter, findWork as getWork } from "@/lib/catalog";
import { Cover } from "../WorkCard";
import Modal from "../Modal";
import Avatar from "./Avatar";
import { methodName } from "../sub/Subscribe";
import { isLifetime, money, months } from "@/data/payment";
import { PriceMonth } from "../Price";
import { banActive, useAccount, verified, type Account, type LoginVia } from "../RoleProvider";
import { api } from "@/lib/api";
import { ConfirmCode } from "../auth/AuthForms";
import {
  IconBell,
  IconHeadphones,
  IconMail,
  IconTelegram,
  IconText,
  IconVK,
  IconBooks,
  IconCrown,
  IconGear,
  IconUser,
  IconStar,
} from "../Icons";

const DAY = 86400000;
const date = (t: number) =>
  new Date(t).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Cont = { work: Work; kind: "audio" | "text"; label: string; href: string };

// Что человек начал слушать или читать — из сохранённых мест в этом браузере
function useContinue(): Cont[] {
  const [items, setItems] = useState<Cont[]>([]);
  const [ver, setVer] = useState(0); // места пришли с другого устройства
  useEffect(() => {
    const on = () => setVer((x) => x + 1);
    window.addEventListener(PLACES_EVT, on);
    return () => window.removeEventListener(PLACES_EVT, on);
  }, []);
  useEffect(() => {
    const out: Cont[] = [];
    try {
      for (let k = 0; k < localStorage.length; k++) {
        const key = localStorage.key(k) || "";
        if (key.startsWith("pg-last:")) {
          const w = getWork(key.slice(8));
          const c = w && getChapter(w, localStorage.getItem(key) || "");
          if (w && c)
            out.push({
              work: w,
              kind: "audio",
              label: chName(c),
              href: `/book/${w.slug}/?format=audio`,
            });
        }
        if (key.startsWith("pg-book:")) {
          const w = getWork(key.slice(8));
          const saved = JSON.parse(localStorage.getItem(key) || "null");
          const c = w && saved && getChapter(w, saved.ch);
          if (w && c)
            out.push({
              work: w,
              kind: "text",
              label: chName(c),
              href: `/book/${w.slug}/read/`,
            });
        }
      }
    } catch {}
    setItems(out);
  }, [ver]);
  return items;
}

export default function Cabinet() {
  const { ready, account, role, logout } = useAccount();
  const router = useRouter();

  useEffect(() => {
    if (ready && !account) router.replace("/login/?next=/account/");
  }, [ready, account, router]);

  if (!ready || !account)
    return (
      <div className="container page">
        <div className="auth__skeleton" aria-hidden />
      </div>
    );

  const sub = role === "subscriber";
  return <CabinetView account={account} sub={sub} logout={logout} />;
}

const TABS = [
  { id: "books", label: "Мои книги", icon: IconBooks },
  { id: "sub", label: "Подписка", icon: IconCrown },
  { id: "profile", label: "Профиль и вход", icon: IconUser },
  { id: "settings", label: "Настройки", icon: IconGear },
] as const;
type Tab = (typeof TABS)[number]["id"];

// какая вкладка открыта — по адресу (#sub и т. п.), чтобы работали ссылки и кнопка «Назад»
function useTab(): [Tab, (t: Tab) => void] {
  const [tab, setTab] = useState<Tab>("books");
  useAnchor((h) => setTab((TABS.find((t) => t.id === h)?.id as Tab) || "books"));
  return [
    tab,
    (t) => {
      clearHash(t);
      setTab(t);
    },
  ];
}

// бан — как просил автор: временный — до какой даты, ПОЖИЗНЕННО — без срока; причина, если автор её написал
function BanBlock({ ban }: { ban: { until: number; reason?: string } }) {
  const life = ban.until > 4e15; // пожизненно — без срока
  return (
    <section className="banbox" aria-label="Блокировка">
      {life ? (
        <div className="banbox__t">Вы заблокированы на неопределённый срок без удаления с сайта</div>
      ) : (
        <>
          <div className="banbox__t">Вы временно заблокированы на сайте</div>
          <div className="banbox__end">Вам недоступны комментарии и лайки</div>
          <div className="banbox__end">
            Блокировка будет снята: <b>{shortDate(ban.until)}</b>
          </div>
        </>
      )}
      {life && <div className="banbox__end">Вам недоступны комментарии и лайки</div>}
      {ban.reason && (
        <div className="banbox__reason">
          <div className="banbox__reason-k">Причина</div>
          <p>{ban.reason}</p>
        </div>
      )}
    </section>
  );
}

// дата коротко, по Москве: 13.11.27
const shortDate = (t: number) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "Europe/Moscow" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return `${p.day}.${p.month}.${p.year}`;
};

function CabinetView({
  account,
  sub,
  logout,
}: {
  account: Account;
  sub: boolean;
  logout: () => void;
}) {
  const router = useRouter();
  const [tab, goTab] = useTab();
  const nav = useRef<HTMLElement>(null);
  // на телефоне вкладки листаются вбок: держим выбранную в поле зрения (без прокрутки страницы)
  useEffect(() => {
    const n = nav.current;
    const a = n?.querySelector<HTMLElement>("a.is-active");
    if (!n || !a || n.scrollWidth <= n.clientWidth) return;
    n.scrollTo({
      left: a.offsetLeft - (n.clientWidth - a.offsetWidth) / 2,
      behavior: "smooth",
    });
  }, [tab]);
  return (
    <div className="container page">
      <h1 className="page__title">Личный кабинет</h1>
      <div className="cab">
        <aside className="cab__side">
          <div className="cab__me">
            <Avatar account={account} sub={sub} size={64} />
            <div>
              <div className="cab__name">{account.name}</div>
              <div className={`cab__status ${sub ? "is-sub" : ""}`}>
                {sub ? "Платный подписчик" : verified(account) ? "Зарегистрированный пользователь" : "Гость сайта: почта не подтверждена"}
              </div>
            </div>
          </div>
          <nav className="cab__nav" aria-label="Разделы кабинета" ref={nav}>
            {TABS.map((t) => (
              <a
                key={t.id}
                href={`#${t.id}`}
                className={tab === t.id ? "is-active" : ""}
                aria-current={tab === t.id ? "page" : undefined}
                onClick={(e) => {
                  // меняем вкладку без прыжка страницы
                  e.preventDefault();
                  goTab(t.id);
                  keepPanelInView();
                }}
              >
                <t.icon size={18} />
                <span>{t.label}</span>
              </a>
            ))}
          </nav>
          <button
            className="btn btn--ghost btn--sm cab__logout"
            onClick={async () => {
              await logout();
              router.push("/");
            }}
          >
            Выйти
          </button>
        </aside>

        <div className="cab__main">
          <PayNotice />
          <SubCounter account={account} />
          {banActive(account) && <BanBlock ban={account.ban!} />}
          {account.via === "email" && account.emailConfirmed === false && (
            <ConfirmBanner account={account} />
          )}
          {!sub && tab !== "sub" && (
            <div className="subpromo">
              <div>
                <div className="subpromo__t">
                  <IconStar size={20} /> Всё творчество — <PriceMonth />
                </div>
                <p>Все книги, аудиофильмы и видео целиком, новые главы сразу после выхода и звезда подписчика у аватара.</p>
              </div>
              <Link href="/subscribe/" className="btn btn--red">
                Оформить платную подписку
              </Link>
            </div>
          )}
          {tab === "books" && (
            <Section title="Мои книги">
              <ContinueBlock />
              <FollowBlock />
            </Section>
          )}
          {tab === "sub" && <SubBlock account={account} sub={sub} />}
          {tab === "profile" && <ProfileBlock account={account} />}
          {tab === "settings" && <SettingsBlock />}
        </div>
      </div>
    </div>
  );
}

// Автор проверил оплату — сообщаем в кабинете, пока человек не нажмёт "Понятно"
function PayNotice() {
  const { account, payments, refresh } = useAccount();
  const [seen, setSeen] = useState<string | null>(null);
  useEffect(() => {
    try {
      setSeen(localStorage.getItem("pg-pay-seen") || "");
    } catch {
      setSeen("");
    }
  }, []);
  // заявка на проверке — раз в минуту узнаём, не решена ли она
  const wait = payments.some((p) => p.status === "pending");
  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!wait) return;
    const id = setInterval(() => !document.hidden && void refresh(), 60_000);
    return () => clearInterval(id);
  }, [wait, refresh]);
  const p = payments.filter((x) => x.status !== "pending" && x.decided && Date.now() - x.decided < 14 * DAY).sort((a, b) => b.decided! - a.decided!)[0];
  if (seen === null || !p || seen === p.id) return null;
  const ok = p.status === "ok";
  const until = account?.subUntil;
  return (
    <div className={`cab__alert ${ok ? "cab__alert--ok" : ""}`} role="status">
      <div className="cab__alert-text">
        <b>{ok ? "Оплата подтверждена" : "Оплата не подтверждена"}</b>
        <p>
          {ok
            ? `Спасибо! Подписка на ${p.months === 12 ? "год" : "месяц"} включена, счётчик обновлён.${until && until > Date.now() && !isLifetime(until) ? ` Действует до ${shortDate(until)}.` : ""}`
            : `${money(p.amount, p.cur)} за ${p.months} ${months(p.months)}. ${p.reason ? `Причина: ${p.reason}` : "Проверьте перевод и отправьте заявку ещё раз."}`}
        </p>
      </div>
      <div className="cab__alert-btns">
        <button
          className="btn btn--outline btn--sm"
          onClick={() => {
            setSeen(p.id);
            try {
              localStorage.setItem("pg-pay-seen", p.id);
            } catch {}
          }}
        >
          Понятно
        </button>
      </div>
    </div>
  );
}

// Почта не подтверждена: ввести код из письма прямо здесь
function ConfirmBanner({ account }: { account: Account }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`cab__alert cab__alert--mail ${open ? "is-open" : ""}`}>
      <span className="cab__alert-ico">
        <IconMail size={22} />
      </span>
      <div className="cab__alert-text">
        <b>Подтвердите почту {account.email}</b>
        <p>
          {open
            ? "Введите 6 цифр из письма или нажмите в письме кнопку \"Подтвердить создание аккаунта\"."
            : "Пока почта не подтверждена, у вас доступ как у гостя сайта: открыты только ознакомительные части, нельзя оставлять комментарии, ставить лайки и оформлять подписку. Через 7 дней после регистрации такой аккаунт удаляется."}
        </p>
        <p>Письмо с кодом пришло при регистрации. Если его нет во входящих, поищите письмо от сайта в папках &quot;Спам&quot;, &quot;Оповещения&quot; или &quot;Рассылки&quot;.</p>
      </div>
      {!open && (
        <div className="cab__alert-btns">
          <button className="btn btn--outline btn--sm" onClick={() => setOpen(true)}>
            Ввести код
          </button>
        </div>
      )}
      {open && (
        <div className="cab__alert-body">
          <ConfirmCode compact />
        </div>
      )}
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="cab__sec" aria-label={title}>
      <h2 className="cab__h">{title}</h2>
      {children}
    </section>
  );
}

function ContinueBlock() {
  const items = useContinue();
  return (
    <>
      <h3 className="cab__sub-h">Продолжить</h3>
      {items.length === 0 ? (
        <p className="cab__empty">
          Здесь появятся книги, которые вы начали слушать или читать.{" "}
          <Link href="/#works">Открыть каталог</Link>
        </p>
      ) : (
        <div className="cab__list">
          {items.map((it) => (
            <Link
              key={`${it.work.slug}-${it.kind}`}
              href={it.href}
              className="mini"
            >
              <div className="mini__cover">
                <Cover work={it.work} />
              </div>
              <div className="mini__body">
                <div className="mini__title">
                  {it.work.title}
                  {it.work.part ? `. ${it.work.part}` : ""}
                </div>
                <div className="mini__sub">{it.label}</div>
                <div className="mini__kind">
                  {it.kind === "audio" ? (
                    <IconHeadphones size={16} />
                  ) : (
                    <IconText size={16} />
                  )}
                  {it.kind === "audio"
                    ? "Продолжить слушать"
                    : "Продолжить читать"}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

function FollowBlock() {
  const { follows, toggleFollow } = useAccount();
  const list = follows.map((s) => getWork(s)).filter(Boolean) as Work[];
  return (
    <>
      <h3 className="cab__sub-h">Слежу за обновлениями проектов</h3>
      {list.length === 0 ? (
        <p className="cab__empty">
          Нажмите &quot;Следить&quot; на странице книги — пришлём уведомление, когда
          выйдет новая глава.
        </p>
      ) : (
        <div className="cab__list">
          {list.map((w) => (
            <div key={w.slug} className="mini">
              <Link href={`/book/${w.slug}/`} className="mini__cover">
                <Cover work={w} />
              </Link>
              <div className="mini__body">
                <Link href={`/book/${w.slug}/`} className="mini__title">
                  {w.title}
                  {w.part ? `. ${w.part}` : ""}
                </Link>
                <div className="mini__sub">
                  {w.chapters?.length || 0}{" "}
                  {w.unit === "серия"
                    ? "сер."
                    : w.unit === "рассказ"
                      ? "расск."
                      : "гл."}
                </div>
                <button
                  className="mini__unfollow"
                  onClick={() => toggleFollow(w.slug)}
                >
                  Не следить
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// счётчик подписки — наверху кабинета, виден всем: без подписки — по нулям;
// после оплаты или выигрыша в рулетке — сколько дней осталось и дата окончания
function SubCounter({ account }: { account: Account }) {
  useSiteVersion();
  const sub = !!account.subUntil && account.subUntil > Date.now();
  const forever = sub && isLifetime(account.subUntil);
  const daysLeft = sub && !forever ? Math.max(0, Math.ceil((account.subUntil! - Date.now()) / DAY)) : 0;
  const soon = sub && !forever && daysLeft <= remindDays(); // за 5 дней — цифра мигает
  return (
    <div className={`subcount ${sub ? "is-on" : ""}`}>
      <div className="subcount__text">
        {forever ? (
          <>Платная подписка — навсегда</>
        ) : sub ? (
          <>
            Ваша подписка закончится <b className="subcount__date">{shortDate(account.subUntil!)}</b> (через{" "}
            <b className={soon ? "subcount__n is-blink" : "subcount__n"}>{daysLeft}</b> {daysWord(daysLeft).replace(/^\d+\s*/, "")})
          </>
        ) : (
          <>
            До завершения платной подписки осталось <b>0 дней</b>
          </>
        )}
      </div>
      {!forever && (
        <Link href="/subscribe/" className={`btn btn--sm ${sub && !soon ? "btn--outline" : "btn--red"}`}>
          {sub ? "Продлить платную подписку" : "Платная подписка"}
        </Link>
      )}
    </div>
  );
}

function SubBlock({ account, sub }: { account: Account; sub: boolean }) {
  useSiteVersion();
  const { payments } = useAccount();
  const left = account.subUntil
    ? Math.ceil((account.subUntil - Date.now()) / DAY)
    : 0;
  const expired = !sub && !!account.subUntil;
  return (
    <Section title="Подписка">
      {sub && account.subUntil ? (
        <div className={`subcard ${left <= 3 && !isLifetime(account.subUntil) ? "is-ending" : ""}`}>
          <div>
            <div className="subcard__state">
              {isLifetime(account.subUntil) ? "Подписка навсегда" : `Активна до ${date(account.subUntil)}`}
            </div>
            <p>
              {isLifetime(account.subUntil)
                ? "Всё творчество открыто без ограничений по сроку."
                : left <= 3
                  ? `Осталось ${left} дн. Продлите, чтобы не потерять доступ.`
                  : `Осталось ${left} дн. За ${daysWord(remindDays())} до конца напомним.`}
            </p>
          </div>
          <Link
            href="/subscribe/"
            className={`btn ${left <= 3 ? "btn--red" : "btn--outline"}`}
          >
            Продлить
          </Link>
        </div>
      ) : (
        <div className="subcard">
          <div>
            <div className="subcard__state">
              {expired
                ? `Закончилась ${date(account.subUntil!)}`
                : "Подписки нет"}
            </div>
            <p>
              <PriceMonth /> — все книги, аудио и видео целиком и звезда
              подписчика у аватара.
            </p>
          </div>
          <Link href="/subscribe/" className="btn btn--red">
            {expired ? "Продлить" : "Оформить платную подписку"}
          </Link>
        </div>
      )}

      <h3 className="cab__sub-h">Платежи</h3>
      {payments.length === 0 ? (
        <p className="cab__empty">Здесь будет история оплат и их статус.</p>
      ) : (
        <div className="pays">
          {payments.map((p) => (
            <div key={p.id} className={`pays__row is-${p.status}`}>
              <div className="pays__main">
                <b>{money(p.amount, p.cur)}</b> за {p.months} {months(p.months)}{" "}
                · {methodName(p.method)}
                <div className="pays__date">
                  {new Date(p.created)
                    .toLocaleDateString("ru-RU", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })
                    .replace(/ г\.$/, "")}
                </div>
                {p.status === "rejected" && p.reason && (
                  <div className="pays__reason">{p.reason}</div>
                )}
              </div>
              <span className="pays__status">
                {p.status === "pending"
                  ? "На проверке"
                  : p.status === "ok"
                    ? "Подтверждено"
                    : "Отклонено"}
              </span>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

const viaName: Record<LoginVia, string> = {
  tg: "Telegram",
  vk: "ВКонтакте",
  email: "Почта",
  google: "Google",
  yandex: "Яндекс",
};

function ProfileBlock({ account }: { account: Account }) {
  const { refresh } = useAccount();
  const [name, setName] = useState(account.name);
  const [saved, setSaved] = useState(false);
  const [nickErr, setNickErr] = useState("");
  const [emailOpen, setEmailOpen] = useState(false);
  const [passOpen, setPassOpen] = useState(false);
  return (
    <Section title="Профиль и вход">
      <AvatarEdit account={account} />
      <form
        className="cab__name-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const n = name.trim().replace(/\s+/g, " ");
          if (
            n.length < 2 ||
            n.length > 32 ||
            !/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(n)
          )
            return setNickErr(
              "Ник — от 2 до 32 символов: буквы, цифры, пробел, точка, дефис, подчёркивание",
            );
          const r = await api("me/", "PATCH", { nick: n });
          if (!r.ok)
            return setNickErr(
              r.data.fields?.nick || r.data.error || "Не удалось сохранить",
            );
          setNickErr("");
          await refresh();
          setSaved(true);
          setTimeout(() => setSaved(false), 2000);
        }}
      >
        <label htmlFor="cab-name">
          Ник (виден в комментариях, у каждого свой)
        </label>
        <div className="cab__inline">
          <input
            id="cab-name"
            value={name}
            maxLength={32}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            className="btn btn--ghost btn--sm"
            disabled={name.trim().length < 2 || name.trim() === account.name}
          >
            {saved ? "Сохранено" : "Сохранить"}
          </button>
        </div>
        {nickErr && (
          <div className="field__err" role="alert">
            {nickErr}
          </div>
        )}
      </form>

      <h3 className="cab__sub-h">Вход</h3>
      <div className="ways">
        <div className="ways__row ways__row--email">
          <span className="ways__icon">
            <IconMail size={20} />
          </span>
          <span className="ways__name">Почта</span>
          <span className="ways__val">
            {account.email || "не указана"}
            {account.email && account.emailConfirmed === false && (
              <em> · не подтверждена</em>
            )}
          </span>
          <button
            className="ways__btn ways__btn--add"
            onClick={() => setEmailOpen(true)}
          >
            {account.email ? "Сменить" : "Указать"}
          </button>
        </div>
      </div>
      {account.email && (
        <button
          className="btn btn--ghost btn--sm"
          onClick={() => setPassOpen(true)}
        >
          Сменить пароль
        </button>
      )}
      {emailOpen && (
        <EmailModal account={account} onClose={() => setEmailOpen(false)} />
      )}
      {passOpen && <PassModal onClose={() => setPassOpen(false)} />}
    </Section>
  );
}

// Фото профиля: обрезаем по центру в квадрат 256×256 прямо в браузере
async function toAvatar(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error("bad"));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (side < 64) throw new Error("small");
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      img,
      (img.naturalWidth - side) / 2,
      (img.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      256,
      256,
    );
    const webp = c.toDataURL("image/webp", 0.85);
    return webp.startsWith("data:image/webp")
      ? webp
      : c.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function AvatarEdit({ account }: { account: Account }) {
  const { refresh, role } = useAccount();
  const input = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const pick = async (file?: File) => {
    if (!file) return;
    setErr("");
    if (!/^image\/(jpeg|png|webp)$/.test(file.type))
      return setErr("Подойдёт фото в JPG, PNG или WebP");
    if (file.size > 5 * 1024 * 1024)
      return setErr("Файл больше 5 МБ — выберите поменьше");
    setBusy(true);
    try {
      const r = await api("me/", "PATCH", { avatar: await toAvatar(file) });
      if (!r.ok) throw new Error(r.data.error || "server");
      await refresh();
    } catch (e) {
      const m = (e as Error).message;
      setErr(
        m === "small"
          ? "Фото слишком маленькое — нужно хотя бы 64×64"
          : m && m !== "server" && !/^[a-z]/i.test(m)
            ? m
            : "Не удалось загрузить это фото",
      );
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="avedit">
      <button
        className="avedit__pic"
        onClick={() => input.current?.click()}
        aria-label="Загрузить фото профиля"
      >
        <Avatar account={account} sub={role === "subscriber"} size={88} />
      </button>
      <div className="avedit__body">
        <div className="avedit__btns">
          <button
            className="btn btn--ghost btn--sm"
            onClick={() => input.current?.click()}
            disabled={busy}
          >
            {busy
              ? "Загружаю…"
              : account.avatar
                ? "Сменить фото"
                : "Загрузить фото"}
          </button>
          {account.avatar && (
            <button
              className="ways__btn"
              onClick={async () => {
                await api("me/", "PATCH", { avatar: null });
                await refresh();
              }}
            >
              Удалить
            </button>
          )}
        </div>
        {err ? (
          <div className="field__err" role="alert">
            {err}
          </div>
        ) : (
          <div className="field__hint">
            JPG, PNG или WebP до 5 МБ. Обрежем в круг по центру.
          </div>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => pick(e.target.files?.[0])}
      />
    </div>
  );
}

// Смена почты: пароль → код на новую почту → готово (старая почта действует, пока новую не подтвердят)
function EmailModal({
  account,
  onClose,
}: {
  account: Account;
  onClose: () => void;
}) {
  const { refresh } = useAccount();
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"form" | "code" | "done">("form");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Сменить почту" onClose={onClose}>
      {step === "done" ? (
        <div className="auth auth--sent">
          <p>Почта изменена. Теперь входите с ней.</p>
          <button className="btn btn--ghost" onClick={onClose}>
            Готово
          </button>
        </div>
      ) : step === "code" ? (
        <form
          className="auth__form"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            if (code.length !== 6) return setErr("Код — 6 цифр из письма");
            setBusy(true);
            const r = await api("auth/confirm/", "POST", { code, email: true });
            setBusy(false);
            if (!r.ok) return setErr(r.data.error || "Неверный код");
            await refresh();
            setStep("done");
          }}
        >
          <p className="auth__lead">
            Мы отправили код на <b>{email}</b>. Введите его — или нажмите кнопку
            в письме.
          </p>
          <div className="field">
            <label htmlFor="m-code">Код из письма</label>
            <div className="field__box">
              <input
                id="m-code"
                className="code-input"
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                inputMode="numeric"
                autoComplete="one-time-code"
              />
            </div>
          </div>
          {err && (
            <div className="field__err" role="alert">
              {err}
            </div>
          )}
          <button className="btn btn--red" disabled={busy}>
            Подтвердить
          </button>
        </form>
      ) : (
        <form
          className="auth__form"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            if (!EMAIL.test(email.trim()))
              return setErr("Проверьте адрес почты");
            if (!pass) return setErr("Введите пароль от аккаунта");
            setBusy(true);
            const r = await api("me/email/", "POST", {
              email: email.trim(),
              password: pass,
            });
            setBusy(false);
            if (!r.ok)
              return setErr(
                r.data.fields?.email ||
                  r.data.fields?.password ||
                  r.data.error ||
                  "Не получилось",
              );
            setErr("");
            setPass("");
            setStep("code");
          }}
        >
          <p className="auth__lead">Сейчас: {account.email}</p>
          <div className="field">
            <label htmlFor="m-email">Новая почта</label>
            <div className="field__box">
              <input
                id="m-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                maxLength={120}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="m-pass">Пароль от аккаунта</label>
            <div className="field__box">
              <input
                id="m-pass"
                type="password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                autoComplete="current-password"
                maxLength={128}
              />
            </div>
          </div>
          {err && (
            <div className="field__err" role="alert">
              {err}
            </div>
          )}
          <button className="btn btn--red" disabled={busy}>
            {busy ? "Отправляем код…" : "Прислать код на новую почту"}
          </button>
        </form>
      )}
    </Modal>
  );
}

function PassModal({ onClose }: { onClose: () => void }) {
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState(false);
  return (
    <Modal title="Сменить пароль" onClose={onClose}>
      {ok ? (
        <div className="auth auth--sent">
          <p>Пароль изменён. На других устройствах нужно будет войти заново.</p>
          <button className="btn btn--ghost" onClick={onClose}>
            Готово
          </button>
        </div>
      ) : (
        <form
          className="auth__form"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            if (!cur) return setErr("Введите текущий пароль");
            if (next.length < 8 || !/\d/.test(next) || !/\p{L}/u.test(next))
              return setErr(
                "Новый пароль — не короче 8 символов, буквы и цифры",
              );
            if (next === cur) return setErr("Новый пароль совпадает с текущим");
            const r = await api("me/password/", "POST", {
              old: cur,
              password: next,
            });
            if (!r.ok)
              return setErr(
                r.data.fields?.old ||
                  r.data.fields?.password ||
                  r.data.error ||
                  "Не получилось",
              );
            setOk(true);
          }}
        >
          <div className="field">
            <label htmlFor="p-cur">Текущий пароль</label>
            <div className="field__box">
              <input
                id="p-cur"
                type="password"
                value={cur}
                onChange={(e) => setCur(e.target.value)}
                autoComplete="current-password"
                maxLength={64}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="p-new">Новый пароль</label>
            <div className="field__box">
              <input
                id="p-new"
                type="password"
                value={next}
                onChange={(e) => setNext(e.target.value)}
                autoComplete="new-password"
                maxLength={64}
              />
            </div>
          </div>
          {err && (
            <div className="field__err" role="alert">
              {err}
            </div>
          )}
          <button className="btn btn--red">Сменить</button>
          <Link href="/reset/" className="auth__link">
            Не помню текущий
          </Link>
        </form>
      )}
    </Modal>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="toggle">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="toggle__ui" aria-hidden />
      <span className="toggle__text">
        {label}
        {hint && <small>{hint}</small>}
      </span>
    </label>
  );
}

// push-уведомления на этом устройстве (телефон, компьютер)
function PushBlock() {
  const [st, setSt] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let live = true;
    pushState().then((x) => live && setSt(x)).catch(() => live && setSt("unsupported"));
    return () => {
      live = false;
    };
  }, []);
  if (!st) return null;
  const hint =
    st === "ios-needs-icon"
      ? "На iPhone и iPad уведомления работают только из значка сайта: \"Поделиться\" → \"На экран «Домой»\", затем откройте сайт с этого значка"
      : st === "unsupported"
        ? "Этот браузер не поддерживает уведомления"
        : st === "denied"
          ? "Уведомления запрещены в настройках браузера для этого сайта"
          : st === "on"
            ? "Новинки сайта будут приходить на это устройство"
            : "Новые главы, книги, новости, товары и благодарности — уведомлением на это устройство";
  const can = st === "on" || st === "off";
  return (
    <>
      <Toggle
        checked={st === "on"}
        label="Push-уведомления на этом устройстве"
        hint={hint}
        onChange={async (v) => {
          if (!can || busy) return;
          setBusy(true);
          setMsg("");
          if (v) {
            const r = await pushOn();
            if (!r.ok) setMsg(r.error || "Не получилось");
          } else await pushOff();
          setSt(await pushState());
          setBusy(false);
        }}
      />
      {st === "on" && (
        <button
          className="btn btn--ghost btn--sm cab__pushtest"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await pushTest();
            setMsg(r.ok && r.data.ok ? "Проверочное уведомление отправлено" : "Не удалось отправить — выключите и включите уведомления снова");
            setBusy(false);
          }}
        >
          Прислать проверочное уведомление
        </button>
      )}
      {msg && <p className="cab__hint">{msg}</p>}
    </>
  );
}

// Вход с кодом из письма — по желанию
function TwoStep() {
  const { account, refresh } = useAccount();
  const [ask, setAsk] = useState(false);
  const [pass, setPass] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  if (!verified(account)) return null;
  const on = !!account.twofa;
  return (
    <>
      <h3 className="cab__sub-h">Вход с кодом: {on ? "включён" : "выключен"}</h3>
      <p className="cab__devs-note">
        Если включить, при входе на новом устройстве сайт спросит не только пароль, но и код из письма на {account.email}. Чужой человек не войдёт, даже если узнает пароль.
        На этом устройстве вводить код заново не придётся, пока вы не выйдете из аккаунта.
      </p>
      {!ask ? (
        <button className="btn btn--ghost btn--sm" onClick={() => (setAsk(true), setErr(""))}>
          {on ? "Выключить" : "Включить вход с кодом"}
        </button>
      ) : (
        <form
          className="auth__form"
          style={{ maxWidth: 360 }}
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const r = await api("me/twofa/", "POST", { on: !on, password: pass });
            setBusy(false);
            if (!r.ok) return setErr(r.data.error || "Не получилось");
            setAsk(false);
            setPass("");
            await refresh();
          }}
        >
          <div className={`field ${err ? "has-error" : ""}`}>
            <label htmlFor="twofa-pass">Ваш пароль</label>
            <div className="field__box">
              <input id="twofa-pass" type="password" value={pass} onChange={(e) => (setPass(e.target.value), setErr(""))} autoComplete="current-password" maxLength={128} autoFocus />
            </div>
            {err && (
              <div className="field__err" role="alert">
                {err}
              </div>
            )}
          </div>
          <div className="gifts__row">
            <button className="btn btn--red btn--sm" disabled={busy || !pass}>
              {on ? "Выключить" : "Включить"}
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => (setAsk(false), setPass(""))}>
              Отмена
            </button>
          </div>
        </form>
      )}
    </>
  );
}

// Устройства, на которых открыт аккаунт: не больше пяти, вход на шестом закрывает самое давнее
function Devices() {
  const [d, setD] = useState<{ max: number; list: { name: string; seen: number; me: boolean }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void api<{ max: number; list: { name: string; seen: number; me: boolean }[] }>("me/devices/").then((r) => r.ok && setD(r.data));
  }, []);
  if (!d) return null;
  const others = d.list.filter((x) => !x.me).length;
  return (
    <>
      <h3 className="cab__sub-h">
        Устройства: {d.list.length} из {d.max}
      </h3>
      <p className="cab__devs-note">
        Аккаунт может быть открыт на {d.max} устройствах. Если войти ещё на одном, сайт сам выйдет из аккаунта там, где им не пользовались дольше всего. Место, где вы
        остановились, общее для всех устройств.
      </p>
      <ul className="cab__devs">
        {d.list.map((x, i) => (
          <li key={i}>
            <b>{x.name}</b>
            <span>{x.me ? "это устройство" : `последний раз ${new Date(x.seen).toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}`}</span>
          </li>
        ))}
      </ul>
      {others > 0 && (
        <button
          className="btn btn--ghost btn--sm cab__devs-out"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await api<typeof d>("me/devices/", "DELETE");
            setBusy(false);
            if (r.ok) setD(r.data);
            else alert(r.data.error || "Не получилось. Попробуйте ещё раз.");
          }}
        >
          Выйти на остальных устройствах
        </button>
      )}
    </>
  );
}

function SettingsBlock() {
  useSiteVersion();
  const { adult, setAdult, notify, setNotify, logout } = useAccount();
  const router = useRouter();
  const [ageAsk, setAgeAsk] = useState(false);
  const [del, setDel] = useState(false);

  return (
    <Section title="Настройки">
      <h3 className="cab__sub-h">Произведения 18+</h3>
      <Toggle
        checked={adult === "yes"}
        label="Показывать произведения 18+"
        hint={
          adult === "yes"
            ? "Возраст подтверждён"
            : adult === "hide"
              ? "Сейчас скрыты из каталога и баннеров"
              : "При открытии такой книги спросим возраст"
        }
        onChange={(v) => (v ? setAgeAsk(true) : setAdult("hide"))}
      />

      <h3 className="cab__sub-h">
        <IconBell size={18} /> Уведомления
      </h3>
      <Toggle
        checked={notify.newBooks}
        onChange={(v) => setNotify({ ...notify, newBooks: v })}
        label="Новые книги и видео"
      />
      <Toggle
        checked={!!notify.news}
        onChange={(v) => setNotify({ ...notify, news: v })}
        label="Новости автора"
        hint="О каждой новой записи в &quot;Новостях&quot;"
      />
      <Toggle
        checked={!!notify.shop}
        onChange={(v) => setNotify({ ...notify, shop: v })}
        label="Обновления магазина"
        hint="Новые товары в &quot;Магазине&quot;"
      />
      <Toggle
        checked={!!notify.thanks}
        onChange={(v) => setNotify({ ...notify, thanks: v })}
        label="Новые благодарности"
      />
      <Toggle
        checked={notify.followed}
        onChange={(v) => setNotify({ ...notify, followed: v })}
        label="Новые главы в книгах, за которыми слежу"
        hint="Письмо на почту (и push, если включён), когда выходит новая глава или эпизод"
      />
      <Toggle
        checked={notify.subEnd}
        onChange={(v) => setNotify({ ...notify, subEnd: v })}
        label="Напомнить о конце подписки"
        hint={`Письмо на почту за ${daysWord(remindDays())} до окончания`}
      />
      <p className="cab__hint">
        На почту приходят письма о новых главах в книгах, за которыми вы следите, и о скором конце подписки.
        Новые книги, новости, товары и благодарности сайт отмечает красной точкой, а с включёнными push-уведомлениями
        они приходят и на устройство.
      </p>
      <PushBlock />

      <TwoStep />
      <Devices />

      <h3 className="cab__sub-h">Аккаунт</h3>
      <button className="cab__danger" onClick={() => setDel(true)}>
        Удалить аккаунт
      </button>

      {ageAsk && (
        <Modal title="Подтвердите возраст" onClose={() => setAgeAsk(false)}>
          <div className="agegate">
            <div className="agegate__mark">18+</div>
            <p>
              В этих произведениях есть сцены и лексика для взрослых. Вам
              исполнилось 18 лет?
            </p>
            <div className="agegate__btns">
              <button
                className="btn btn--red"
                data-autofocus
                onClick={() => {
                  setAdult("yes");
                  setAgeAsk(false);
                }}
              >
                Да, мне есть 18
              </button>
              <button
                className="btn btn--ghost"
                onClick={() => setAgeAsk(false)}
              >
                Нет
              </button>
            </div>
          </div>
        </Modal>
      )}
      {del && <DeleteModal onClose={() => setDel(false)} />}
    </Section>
  );
}

// Удаление аккаунта — по паролю, на сервере (раньше кнопка только выходила из аккаунта)
function DeleteModal({ onClose }: { onClose: () => void }) {
  const { refresh } = useAccount();
  const router = useRouter();
  const [pass, setPass] = useState("");
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  return (
        <Modal title="Удалить аккаунт?" onClose={onClose}>
          <form
            className="auth auth--sent"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!pass) return setErr("Введите пароль");
              setBusy(true);
              const r = await api("me/delete/", "POST", { password: pass });
              setBusy(false);
              if (!r.ok) return setErr(r.data.error || "Не получилось удалить аккаунт");
              await refresh();
              router.push("/");
            }}
          >
            <p>
              Удалятся профиль, почта, подписка, сохранённые места в книгах и настройки. Комментарии останутся без имени. Это
              нельзя отменить.
            </p>
            <div className={`field ${err ? "has-error" : ""}`}>
              <label htmlFor="del-pass">Пароль от аккаунта</label>
              <div className="field__box">
                <input id="del-pass" type="password" value={pass} onChange={(e) => (setPass(e.target.value), setErr(undefined))} autoComplete="current-password" maxLength={64} />
              </div>
              {err && (
                <div className="field__err" role="alert">
                  {err}
                </div>
              )}
            </div>
            <button className="btn btn--red" disabled={busy}>
              {busy ? "Удаляем…" : "Удалить навсегда"}
            </button>
            <button type="button" className="btn btn--ghost" onClick={onClose} data-autofocus>
              Отмена
            </button>
          </form>
        </Modal>
  );
}
