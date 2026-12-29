"use client";

import { clearHash, useAnchor } from "@/lib/anchor";
import { daysWord, remindDays } from "@/lib/site";
import { keepPanelInView } from "@/lib/ui";
import { isLifetime, LIFETIME } from "@/data/payment";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { allWorks } from "@/lib/catalog";
import WorksEditor from "./WorksEditor";
import DriveImport from "./DriveImport";
import GiftsAdmin from "./GiftsAdmin";
import NotifyAdmin from "./NotifyAdmin";
import BannersEditor from "./BannersEditor";
import ShopEditor from "./ShopEditor";
import NewsEditor from "./NewsEditor";
import PagesEditor, { hasUnsaved } from "./PagesEditor";
import { loadNews } from "@/lib/news";
import type { C } from "@/lib/comments";
import { api } from "@/lib/api";
import {
  ADMINS,
  loadAdmin,
  saveAdmin,
  savePublicSettings,
  type AdminData,
  type AdminId,
  type APay,
  type AGone,
  type AUser,
} from "@/lib/adminData";
import { loadContent } from "@/lib/store";
import { money, months, rub } from "@/data/payment";
import { methodName } from "../sub/Subscribe";
import { useAccount } from "../RoleProvider";
import Avatar from "../account/Avatar";
import Modal from "../Modal";
import { IconBag, IconBell, IconTelegram, IconBooks, IconText, IconChat, IconCheck, IconCrown, IconGear, IconGrid, IconImage, IconUser, IconUpload, IconGift } from "../Icons";

/*
  Админка (этап 8). Для автора и супруги: подтверждение оплат, пользователи, комментарии,
  доступ к эпизодам, порядок книг, баннеры, уведомления и реквизиты.
  В прототипе всё хранится в этом браузере; вход — без пароля.
*/

const DAY = 86400000;
const dt = (t: number) =>
  new Date(t).toLocaleString("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const d = (t: number) =>
  new Date(t)
    .toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
    })
    .replace(/ г\.$/, "");
const addMonths = (from: number, n: number) => {
  const x = new Date(from);
  x.setMonth(x.getMonth() + n);
  return x.getTime();
};

const TABS = [
  { id: "overview", label: "Обзор" },
  { id: "payments", label: "Оплаты" },
  { id: "users", label: "Пользователи" },
  { id: "news", label: "Новости" },
  { id: "comments", label: "Комментарии" },
  { id: "works", label: "Произведения" },
  { id: "drive", label: "Google Диск" },
  { id: "gifts", label: "Подарки и розыгрыш" },
  { id: "notify", label: "Уведомления" },
  { id: "banners", label: "Баннеры" },
  { id: "shop", label: "Магазин" },
  { id: "pages", label: "Страницы" },
  { id: "settings", label: "Настройки" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function useTab(): [Tab, (t: Tab) => void] {
  const [tab, setTab] = useState<Tab>("overview");
  useAnchor((h) => setTab((TABS.find((t) => t.id === h)?.id as Tab) || "overview"));
  // смена вкладки без рывков: страница остаётся на месте; только если начало раздела уехало вверх за экран —
  // мягко возвращаем к началу раздела (а не к самому верху сайта)
  const go = (t: Tab) => {
    if (hasUnsaved() && !confirm("Есть несохранённые изменения. Уйти без сохранения?")) return;
    clearHash(t);
    setTab(t);
    keepPanelInView();
  };
  return [tab, go];
}

/*
  Вход: логин и пароль проверяет сервер, он же выдаёт сессию (cookie, недоступная скриптам).
  Метка pg-admin в браузере — только для внешнего вида (ссылка «Админка» в шапке и т.п.);
  права проверяются на сервере при каждом сохранении.
*/
const API = `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/admin`;
const mark = (id: AdminId | null) => {
  try {
    if (id) localStorage.setItem("pg-admin", id);
    else localStorage.removeItem("pg-admin");
  } catch {}
};

export default function Admin() {
  const [who, setWho] = useState<AdminId | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    (async () => {
      try {
        const r = await fetch(`${API}/me/`, {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (r.ok) {
          const j = await r.json();
          if (j.role === "author" || j.role === "wife") {
            await loadContent(true); // полные данные: черновики и тексты глав
            setWho(j.role);
            mark(j.role);
          }
        } else mark(null);
      } catch {}
      setReady(true);
    })();
  }, []);
  const onLogin = async (id: AdminId) => {
    await loadContent(true);
    mark(id);
    setWho(id);
  };
  const onLogout = async () => {
    try {
      await fetch(`${API}/logout/`, {
        method: "POST",
        credentials: "same-origin",
      });
    } catch {}
    mark(null);
    setWho(null);
    await loadContent(false);
  };
  if (!ready)
    return (
      <div className="container page">
        <div className="auth__skeleton" />
      </div>
    );
  if (!who) return <AdminLogin onLogin={onLogin} />;
  return <Panel key={who} who={who} onLogout={onLogout} />;
}

function AdminLogin({ onLogin }: { onLogin: (id: AdminId) => void }) {
  const [login, setLogin] = useState("");
  const [pass, setPass] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<{ ticket: string; sent: boolean } | null>(null);
  if (step) return <AdminCode step={step} onLogin={onLogin} onBack={() => setStep(null)} />;
  return (
    <div className="container page auth-page">
      <div className="auth-card">
        <h1 className="auth-card__title">Админка</h1>
        <form
          className="auth__form"
          onSubmit={async (e) => {
            e.preventDefault();
            setErr(null);
            setBusy(true);
            try {
              const r = await fetch(`${API}/login/`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify({ login, password: pass }),
              });
              const j = await r.json().catch(() => ({}));
              if (!r.ok) setErr(j.error || "Не удалось войти");
              else if (j.need === "code") setStep({ ticket: j.ticket, sent: !!j.sent });
              else onLogin(j.role);
            } catch {
              setErr("Нет связи с сервером");
            }
            setPass("");
            setBusy(false);
          }}
        >
          <div className="field">
            <label htmlFor="adm-login">Логин</label>
            <div className="field__box">
              <input
                id="adm-login"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                autoComplete="username"
                maxLength={64}
                spellCheck={false}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="adm-pass">Пароль</label>
            <div className="field__box">
              <input
                id="adm-pass"
                type="password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                autoComplete="current-password"
                maxLength={256}
              />
            </div>
          </div>
          {err && (
            <div className="field__err" role="alert">
              {err}
            </div>
          )}
          <button
            className="btn btn--red auth__submit"
            disabled={busy || !login || !pass}
          >
            {busy ? "Вход…" : "Войти"}
          </button>
        </form>
      </div>
    </div>
  );
}

// второй шаг: код из Telegram-бота или запасной
function AdminCode({ step, onLogin, onBack }: { step: { ticket: string; sent: boolean }; onLogin: (id: AdminId) => void; onBack: () => void }) {
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="container page auth-page">
      <div className="auth-card">
        <h1 className="auth-card__title">Код для входа</h1>
        <form
          className="auth__form"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setErr("");
            const r = await api<{ role: AdminId }>("admin/login/code/", "POST", { ticket: step.ticket, code });
            setBusy(false);
            if (r.ok) onLogin(r.data.role);
            else {
              setErr(r.data.error || "Не удалось войти");
              setCode("");
            }
          }}
        >
          <p className="auth__muted">
            {step.sent ? "Код пришёл вам в Telegram, в бот уведомлений. Он действует 5 минут." : "Бот не смог прислать код: нет связи с Telegram. Введите запасной код."}
          </p>
          <div className="field">
            <label htmlFor="adm-code">{step.sent ? "Код из Telegram или запасной" : "Запасной код"}</label>
            <div className="field__box">
              <input id="adm-code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" maxLength={20} autoFocus spellCheck={false} />
            </div>
          </div>
          {err && (
            <div className="field__err" role="alert">
              {err}
            </div>
          )}
          <button className="btn btn--red auth__submit" disabled={busy || code.trim().length < 6}>
            {busy ? "Проверяем…" : "Войти"}
          </button>
          <button type="button" className="auth__inline" onClick={onBack}>
            Начать заново
          </button>
        </form>
      </div>
    </div>
  );
}

function Panel({ who, onLogout }: { who: AdminId; onLogout: () => void }) {
  // настройки уведомлений админки — пока в браузере; пользователи, оплаты и комментарии — с сервера
  const [data, setData] = useState<AdminData | null>(null);
  const [srv, setSrv] = useState<{ users: AUser[]; payments: APay[]; gone?: AGone[] } | null>(
    null,
  );
  const [flatComments, setFlat] = useState<(C & { slug: string })[]>([]);
  const [tab, go] = useTab();

  const reload = useCallback(async () => {
    const [u, c] = await Promise.all([
      api<{ users: AUser[]; payments: APay[]; gone?: AGone[] }>("admin/users/"),
      api<(C & { slug: string })[]>("admin/comments/"),
    ]);
    if (u.ok) setSrv(u.data);
    if (c.ok && Array.isArray(c.data)) setFlat(c.data);
  }, []);

  useEffect(() => {
    setData(loadAdmin());
    reload();
    const id = setInterval(reload, 60000); // новые оплаты и жалобы появляются сами
    return () => clearInterval(id);
  }, [reload]);

  const save = useCallback((next: AdminData) => {
    setData(next);
    saveAdmin(next);
  }, []);
  // журнал ведёт сервер (кто что сделал) — здесь ничего не дописываем
  const log = (next: AdminData, text: string): AdminData => (void text, next);

  const post = async (path: string, body: unknown) => {
    const r = await api(`admin/${path}`, "POST", body);
    if (!r.ok) alert(r.data.error || "Не получилось");
    await reload();
  };

  if (!data || !srv)
    return (
      <div className="container page">
        <div className="auth__skeleton" />
      </div>
    );

  const users = srv.users;
  const allPays = srv.payments;
  const pending = allPays.filter((p) => p.status === "pending").length;
  const reported = flatComments.filter(
    (c) => (c.reports?.length || 0) > 0 && !c.hidden && !c.deleted,
  ).length;
  const bans = users.filter((u) => u.noComments).map((u) => u.id);
  const blockedIds = users.filter((u) => u.blocked).map((u) => u.id);

  const decide = (p: APay, ok: boolean, reason?: string) =>
    post("payments/decide/", { id: p.id, ok, reason });
  const setSub = (u: AUser, until: number | undefined) =>
    post("users/action/", {
      id: u.id,
      action: "sub",
      until: until && until > 0 ? until : 0,
    });
  const toggleBan = (u: AUser) =>
    post("users/action/", {
      id: u.id,
      action: u.noComments ? "unmute" : "mute",
    });
  const toggleBlock = (u: AUser) => {
    if (
      !u.blocked &&
      !confirm(
        `Заблокировать "${u.name}"? Пользователь не сможет войти, все его входы завершатся.`,
      )
    )
      return;
    post("users/action/", {
      id: u.id,
      action: u.blocked ? "unblock" : "block",
    });
  };
  const confirmMail = (u: AUser) => {
    if (!confirm(`Подтвердить почту ${u.email || ""} у "${u.name}" вручную? Делайте так, только если уверены, что адрес настоящий и принадлежит этому человеку.`)) return;
    post("users/action/", { id: u.id, action: "confirm" });
  };
  const banUser = (u: AUser, term: "date" | "life", reason: string, until?: string) => post("users/action/", { id: u.id, action: "ban", term, until, reason });
  const unbanUser = (u: AUser) => post("users/action/", { id: u.id, action: "unban" });
  const banForever = async (u: AUser, reason: string) => {
    const r = await api<{ mailed?: boolean }>("admin/users/action/", "POST", { id: u.id, action: "ban_forever", reason });
    if (!r.ok) alert(r.data.error || "Не получилось");
    else if (!r.data.mailed) alert(`Аккаунт "${u.name}" удалён, почта закрыта для регистрации. Письмо отправить не удалось — сообщите причину сами, если нужно.`);
    await reload();
  };
  const unbanEmail = (g: AGone) => {
    if (!confirm(`Разрешить снова зарегистрироваться с почты, которая была у "${g.name}"?`)) return;
    post("users/action/", { action: "unban_email", hash: g.hash });
  };
  const removeUser = (u: AUser) => {
    if (
      !confirm(
        `Удалить пользователя "${u.name}" без бана? Аккаунт и его оплаты будут удалены, комментарии останутся как "удалённый пользователь", письмо не отправится, а с этой почты можно будет зарегистрироваться снова. Отменить нельзя.`,
      )
    )
      return;
    post("users/action/", { id: u.id, action: "delete" });
  };
  // модерация: скрыть / вернуть / снять жалобы / удалить
  const patchComment = (_slug: string, id: string, p: Partial<C> | null) => {
    const action =
      p === null || p.deleted
        ? "delete"
        : p.hidden === true
          ? "hide"
          : p.hidden === false
            ? "unhide"
            : p.reports
              ? "dismiss"
              : null;
    if (action) post("comments/action/", { id, action });
  };

  const counts: Partial<Record<Tab, number>> = {
    payments: pending,
    comments: reported,
  };
  const icons: Partial<Record<Tab, React.ReactNode>> = {
    overview: <IconGrid size={18} />,
    comments: <IconChat size={18} />,
    news: <IconBell size={18} />,
    banners: <IconImage size={18} />,
    payments: <IconCrown size={18} />,
    users: <IconUser size={18} />,
    works: <IconBooks size={18} />,
    settings: <IconGear size={18} />,
    shop: <IconBag size={18} />,
    pages: <IconText size={18} />,
    notify: <IconTelegram size={18} />,
    drive: <IconUpload size={18} />,
    gifts: <IconGift size={18} />,
  };

  return (
    <div className="container page adm guard-off">
      <div className="adm__top">
        <h1 className="page__title">Админка</h1>
        <div className="adm__who">
          Вы вошли как <b>{ADMINS[who]}</b>
          <button className="btn btn--ghost btn--sm" onClick={onLogout}>
            Выйти
          </button>
        </div>
      </div>
      <div className="cab">
        <aside className="cab__side adm__side">
          <nav className="cab__nav" aria-label="Разделы админки">
            {TABS.filter((t) => t.id !== "news" || who === "author").map((t) => (
              <a
                key={t.id}
                href={`#${t.id}`}
                className={tab === t.id ? "is-active" : ""}
                aria-current={tab === t.id ? "page" : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  go(t.id);
                }}
              >
                {icons[t.id]}
                <span>{t.label}</span>
                {!!counts[t.id] && (
                  <em className="adm__badge">{counts[t.id]}</em>
                )}
              </a>
            ))}
          </nav>
        </aside>
        <div className="cab__main">
          {tab === "overview" && (
            <Overview
              users={users}
              pays={allPays}
              reported={reported}
              data={data}
              go={go}
            />
          )}
          {tab === "payments" && <Payments pays={allPays} onDecide={decide} />}
          {tab === "users" && (
            <Users
              users={users}
              pays={allPays}
              bans={bans}
              blocked={blockedIds}
              onSub={setSub}
              onBan={toggleBan}
              onBlock={toggleBlock}
              onDelete={removeUser}
              onConfirm={confirmMail}
              onTimeBan={banUser}
              onUnban={unbanUser}
              onForever={banForever}
              gone={srv.gone || []}
              onUnbanEmail={unbanEmail}
              myRole="guest"
            />
          )}
          {tab === "comments" && (
            <Comments list={flatComments} onPatch={patchComment} />
          )}
          {tab === "works" && <WorksEditor />}
          {tab === "drive" && <DriveImport />}
          {tab === "gifts" && <GiftsAdmin />}
          {tab === "notify" && <NotifyAdmin />}
          {tab === "banners" && <BannersEditor />}
          {tab === "pages" && <PagesEditor />}
          {tab === "shop" && <ShopEditor onLog={() => {}} />}
          {tab === "news" &&
            (who === "author" ? (
              <NewsEditor />
            ) : (
              <p className="cab__empty">Новости публикует только автор.</p>
            ))}
          {tab === "settings" && (
            <Settings
              data={data}
              onSave={(s) => {
                save(log({ ...data, settings: s }, "Изменил(а) настройки"));
                void savePublicSettings(s);
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function Sec({
  title,
  children,
  right,
}: {
  title: string;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <section className="cab__sec">
      <div className="adm__head">
        <h2 className="cab__h">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function Overview({
  users,
  pays,
  reported,
  data,
  go,
}: {
  users: AUser[];
  pays: APay[];
  reported: number;
  data: AdminData;
  go: (t: Tab) => void;
}) {
  // платные — без подписки "навсегда" (это подарок, не оплата)
  const subs = users.filter((u) => (u.subUntil || 0) > Date.now() && !isLifetime(u.subUntil)).length;
  const pending = pays.filter((p) => p.status === "pending").length;
  const recent = pays.filter(
    (p) => p.status === "ok" && Date.now() - (p.decided || 0) < 30 * DAY,
  );
  // рубли и доллары считаем отдельно
  const month = [
    rub(
      recent.filter((p) => p.cur !== "USD").reduce((s, p) => s + p.amount, 0),
    ),
    money(
      recent.filter((p) => p.cur === "USD").reduce((s, p) => s + p.amount, 0),
      "USD",
    ),
  ]
    .filter((x, i) => i === 0 || x !== "0$")
    .join(" + ");
  const ending = users.filter(
    (u) =>
      u.subUntil &&
      u.subUntil > Date.now() &&
      u.subUntil - Date.now() < remindDays() * DAY,
  ).length;
  // 1 подписчик, 2 подписчика, 5 подписчиков
  const pl = (n: number, one: string, few: string, many: string) => {
    const a = n % 10,
      b = n % 100;
    return a === 1 && b !== 11
      ? one
      : a >= 2 && a <= 4 && (b < 12 || b > 14)
        ? few
        : many;
  };
  const tiles = [
    { n: users.length, l: "зарегистрировано", t: "users" as Tab },
    {
      n: subs,
      l: pl(
        subs,
        "платный подписчик",
        "платных подписчика",
        "платных подписчиков",
      ),
      t: "users" as Tab,
    },
    {
      n: pending,
      l: pl(
        pending,
        "оплата на проверке",
        "оплаты на проверке",
        "оплат на проверке",
      ),
      t: "payments" as Tab,
      hot: pending > 0,
    },
    {
      n: reported,
      l: pl(
        reported,
        "жалоба на комментарии",
        "жалобы на комментарии",
        "жалоб на комментарии",
      ),
      t: "comments" as Tab,
      hot: reported > 0,
    },
  ];
  return (
    <>
      <div className="tiles">
        {tiles.map((x) => (
          <button
            key={x.l}
            className={`tile ${x.hot ? "is-hot" : ""}`}
            onClick={() => go(x.t)}
          >
            <span className="tile__n">{x.n}</span>
            <span className="tile__l">{x.l}</span>
          </button>
        ))}
      </div>
      <Sec title="Сводка">
        <ul className="adm__facts">
          <li>
            Подтверждено оплат за 30 дней: <b>{month}</b>
          </li>
          <li>
            Подписка заканчивается в ближайшие {daysWord(remindDays())}: <b>{ending}</b>
          </li>
          <li>
            Уведомления об оплатах, комментариях и жалобах приходят через бота в Telegram —{" "}
            <button className="adm__link" onClick={() => go("notify")}>
              настроить
            </button>
          </li>
        </ul>
      </Sec>
      <ServerLog />
    </>
  );
}

// Общий журнал с сервера: кто из администраторов что сделал и когда
function ServerLog() {
  const [list, setList] = useState<
    { t: number; who: string; text: string }[] | null
  >(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let off = false;
    const load = () =>
      fetch(`${API}/log/`, { cache: "no-store", credentials: "same-origin" })
        .then((r) => (r.ok ? r.json() : []))
        .then((v) => !off && Array.isArray(v) && setList(v))
        .catch(() => {});
    load();
    const id = setInterval(load, 30000); // журнал обновляется сам — видно, что сделал другой администратор
    return () => {
      off = true;
      clearInterval(id);
    };
  }, []);
  const shown = list ? (all ? list : list.slice(0, 15)) : [];
  return (
    <Sec title="Последние действия">
      {list === null ? null : list.length === 0 ? (
        <p className="cab__empty">
          Пока пусто. Здесь видно, кто из вас что добавил, изменил и подтвердил.
        </p>
      ) : (
        <>
          <ol className="adm__log">
            {shown.map((l, i) => (
              <li key={i}>
                <time>{dt(l.t)}</time> <b>{l.who.replace(/ \(.*\)$/, "")}</b>{" "}
                {l.text}
              </li>
            ))}
          </ol>
          {list.length > 15 && (
            <button className="adm__link" onClick={() => setAll(!all)}>
              {all ? "Свернуть" : `Показать всё (${list.length})`}
            </button>
          )}
        </>
      )}
    </Sec>
  );
}

const REASONS = [
  "Перевод не найден. Проверьте сумму и реквизиты.",
  "Сумма меньше нужной. Доплатите разницу и отправьте заявку ещё раз.",
  "Не удалось понять, чей это перевод. Напишите в поддержку.",
];

function Payments({
  pays,
  onDecide,
}: {
  pays: APay[];
  onDecide: (p: APay, ok: boolean, reason?: string) => void;
}) {
  const [f, setF] = useState<"pending" | "ok" | "rejected" | "all">("pending");
  const [receipt, setReceipt] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState(REASONS[0]);
  const n = (s: APay["status"]) => pays.filter((p) => p.status === s).length;
  const list = pays.filter((p) => f === "all" || p.status === f);
  const filters: [typeof f, string][] = [
    ["pending", `На проверке (${n("pending")})`],
    ["ok", `Подтверждённые (${n("ok")})`],
    ["rejected", `Отклонённые (${n("rejected")})`],
    ["all", "Все"],
  ];
  return (
    <Sec title="Оплаты">
      <div className="adm__filters" role="tablist">
        {filters.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={f === id}
            className={f === id ? "is-on" : ""}
            onClick={() => setF(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="cab__hint">
        Сверьте перевод в банке или кошельке по коду, сумме и имени отправителя,
        потом нажмите &quot;Подтвердить&quot; — подписка включится сразу, человеку придёт
        уведомление.
      </p>
      {list.length === 0 ? (
        <p className="cab__empty">
          {f === "pending" ? "Новых оплат нет." : "Пусто."}
        </p>
      ) : (
        <div className="apays">
          {list.map((p) => (
            <article key={p.id} className={`apay is-${p.status}`}>
              <div className="apay__main">
                <div className="apay__sum">
                  {money(p.amount, p.cur)}{" "}
                  <span>
                    за {p.months} {months(p.months)}
                  </span>
                </div>
                <div className="apay__who">
                  {p.userName} {p.me && <em>(вы)</em>}
                </div>
                <dl className="apay__dl">
                  {p.email && (
                    <>
                      <dt>Почта</dt>
                      <dd>
                        <a href={`mailto:${p.email}`}>{p.email}</a>
                      </dd>
                    </>
                  )}
                  <dt>Способ</dt>
                  <dd>{methodName(p.method)}</dd>
                  <dt>Оплачено с</dt>
                  <dd className="apay__from">{p.sender}</dd>
                  {p.note && (
                    <>
                      <dt>Комментарий</dt>
                      <dd>{p.note}</dd>
                    </>
                  )}
                  <dt>Отправлено</dt>
                  <dd>{dt(p.created)}</dd>
                  {p.status !== "pending" && (
                    <>
                      <dt>
                        {p.status === "ok" ? "Подтвердил(а)" : "Отклонил(а)"}
                      </dt>
                      <dd>
                        {p.decidedBy || "—"}
                        {p.decided ? `, ${dt(p.decided)}` : ""}
                      </dd>
                    </>
                  )}
                  {p.reason && (
                    <>
                      <dt>Причина</dt>
                      <dd>{p.reason}</dd>
                    </>
                  )}
                </dl>
              </div>
              <div className="apay__side">
                {p.receipt && p.receiptPdf ? (
                  <a className="btn btn--ghost btn--sm" href={p.receipt} target="_blank" rel="noopener noreferrer">
                    Чек PDF
                  </a>
                ) : p.receipt ? (
                  <button
                    className="apay__receipt"
                    onClick={() => setReceipt(p.receipt!)}
                    aria-label="Открыть чек"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.receipt} alt="" />
                  </button>
                ) : (
                  <span className="apay__noreceipt">Чек не приложен</span>
                )}
                {p.status === "pending" &&
                  (rejecting === p.id ? (
                    <div className="apay__reject">
                      <select
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        aria-label="Причина отказа"
                      >
                        {REASONS.map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                      <div className="apay__btns">
                        <button
                          className="btn btn--ghost btn--sm"
                          onClick={() => setRejecting(null)}
                        >
                          Отмена
                        </button>
                        <button
                          className="btn btn--red btn--sm"
                          onClick={() => {
                            onDecide(p, false, reason);
                            setRejecting(null);
                          }}
                        >
                          Отклонить
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="apay__btns">
                      <button
                        className="btn btn--ok btn--sm"
                        onClick={() => onDecide(p, true)}
                      >
                        <IconCheck size={16} /> Подтвердить
                      </button>
                      <button
                        className="btn btn--ghost btn--sm"
                        onClick={() => (
                          setRejecting(p.id),
                          setReason(REASONS[0])
                        )}
                      >
                        Отклонить
                      </button>
                    </div>
                  ))}
                {p.status !== "pending" && (
                  <span className={`pays__status`}>
                    {p.status === "ok" ? "Подтверждено" : "Отклонено"}
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {receipt && (
        <Modal
          title="Чек"
          onClose={() => setReceipt(null)}
          className="modal--receipt"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={receipt} alt="Чек об оплате" className="receipt-big" />
        </Modal>
      )}
    </Sec>
  );
}

function Users({
  users,
  pays,
  bans,
  blocked,
  onSub,
  onBan,
  onBlock,
  onDelete,
  onConfirm,
  onTimeBan,
  onUnban,
  onForever,
  gone,
  onUnbanEmail,
  myRole,
}: {
  users: AUser[];
  pays: APay[];
  bans: string[];
  blocked: string[];
  onSub: (u: AUser, until: number | undefined, text: string) => void;
  onBan: (u: AUser) => void;
  onBlock: (u: AUser) => void;
  onDelete: (u: AUser) => void;
  onConfirm: (u: AUser) => void;
  onTimeBan: (u: AUser, term: "date" | "life", reason: string, until?: string) => void;
  onUnban: (u: AUser) => void;
  onForever: (u: AUser, reason: string) => Promise<void>;
  gone: AGone[];
  onUnbanEmail: (g: AGone) => void;
  myRole: string;
}) {
  const [q, setQ] = useState("");
  const [f, setF] = useState<"all" | "sub" | "friends" | "free" | "banned" | "gone" | "blocked">("all");
  const [form, setForm] = useState<{ id: string; kind: "ban" | "forever"; term: "date" | "life"; until: string; reason: string } | null>(null);
  // завтрашняя дата — самая ранняя, до которой можно забанить
  const minDate = new Date(Date.now() + 864e5).toLocaleDateString("sv-SE", { timeZone: "Europe/Moscow" });
  const [busy, setBusy] = useState(false);
  const now = Date.now();
  const list = users.filter((u) => {
    const s =
      `${u.name} ${u.email || ""} ${u.tg || ""} ${u.vk || ""}`.toLowerCase();
    const isSub = (u.subUntil || 0) > now;
    const isBl = blocked.includes(u.id);
    const isBan = (u.banUntil || 0) > now;
    return (
      s.includes(q.trim().toLowerCase()) &&
      (f === "all" ||
        (f === "banned"
          ? isBan
          : f === "blocked"
            ? isBl
            : !isBl && (f === "sub" ? isSub && !isLifetime(u.subUntil) : f === "friends" ? isSub && isLifetime(u.subUntil) : !isSub)))
    );
  });
  return (
    <Sec
      title="Пользователи"
      right={<span className="adm__count">{list.length}</span>}
    >
      <div className="adm__tools">
        <input
          className="adm__search"
          placeholder="Поиск: имя, почта, Telegram, ВК"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Поиск пользователей"
        />
        <div className="adm__filters" role="tablist">
          {(
            [
              ["all", "Все"],
              ["sub", "Платные подписчики"],
              ["friends", "Друзья"],
              ["free", "Зарегистрированные"],
              ["banned", "Забаненные"],
              ["gone", "Удалённые навсегда"],
              ...(blocked.length ? ([["blocked", "Заблокированные"]] as const) : []),
            ] as const
          ).map(([id, l]) => (
            <button
              key={id}
              role="tab"
              aria-selected={f === id}
              className={f === id ? "is-on" : ""}
              onClick={() => setF(id)}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      {f === "gone" ? (
        <div className="ausers">
          {gone.length === 0 && <p className="adm__empty">Никого не удаляли навсегда.</p>}
          {gone.map((g) => (
            <article key={g.hash} className="auser is-blocked">
              <div className="auser__main">
                <div className="auser__name">
                  {g.name} <span className="auser__ban auser__ban--hard">удалён навсегда</span>
                </div>
                <div className="auser__meta">
                  {d(g.created)}
                  {g.by ? ` · ${g.by}` : ""} · с этой почты нельзя зарегистрироваться
                </div>
                {g.reason && <div className="auser__reason">{g.reason}</div>}
              </div>
              <div className="auser__status">
                <div className="auser__btns">
                  <button onClick={() => onUnbanEmail(g)}>Разрешить регистрацию</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
      <div className="ausers">
        {list.map((u) => {
          const isSub = (u.subUntil || 0) > now;
          const banned = bans.includes(u.id);
          const isBl = blocked.includes(u.id);
          const isBan = (u.banUntil || 0) > now;
          const open = form?.id === u.id ? form : null;
          const okp = pays.filter(
            (p) => p.userId === u.id && p.status === "ok",
          );
          const paid = [
            rub(
              okp
                .filter((p) => p.cur !== "USD")
                .reduce((s, p) => s + p.amount, 0),
            ),
            money(
              okp
                .filter((p) => p.cur === "USD")
                .reduce((s, p) => s + p.amount, 0),
              "USD",
            ),
          ]
            .filter((x, i) => i === 0 || x !== "0$")
            .join(" + ");
          return (
            <article key={u.id} className={`auser ${isBl ? "is-blocked" : ""}`}>
              <Avatar
                account={u}
                sub={isSub || (u.me && myRole === "subscriber")}
                size={40}
              />
              <div className="auser__main">
                <div className="auser__name">
                  {u.name} {u.me && <em>(вы)</em>}{" "}
                  {isBl ? (
                    <span className="auser__ban auser__ban--hard">
                      заблокирован
                    </span>
                  ) : isBan ? (
                    <span className="auser__ban auser__ban--hard">{u.banUntil! > 4e15 ? "бан ПОЖИЗНЕННО" : `бан до ${d(u.banUntil!)}`}</span>
                  ) : (
                    banned && (
                      <span className="auser__ban">без комментариев</span>
                    )
                  )}
                </div>
                <div className="auser__contacts">
                  {[u.email, u.tg, u.vk].filter(Boolean).join(" · ") || "—"}
                </div>
                <div className="auser__meta">
                  С нами с {d(u.created)} · оплачено {paid}
                </div>
                {isBan && u.banReason && <div className="auser__reason">Причина бана: {u.banReason}</div>}
                {open && (
                  <div className={`banform ${open.kind === "forever" ? "banform--forever" : ""}`}>
                    {open.kind === "ban" ? (
                      <>
                        <div className="banform__t">Бан для "{u.name}"</div>
                        <p className="banform__hint">Комментарии (читать и писать) и лайки закрыты. Книги, подписка и донаты работают как обычно. Платный подписчик остаётся в благодарностях и счётчиках. "До даты" — сайт сам снимет блокировку в выбранный день. ПОЖИЗНЕННО — без срока, пока вы сами не снимете бан; аккаунт не удаляется.</p>
                        <div className="banform__terms" role="radiogroup" aria-label="Срок бана">
                          {(
                            [
                              ["date", "До даты"],
                              ["life", "ПОЖИЗНЕННО"],
                            ] as const
                          ).map(([t, l]) => (
                            <button key={t} role="radio" aria-checked={open.term === t} className={open.term === t ? "is-on" : ""} onClick={() => setForm({ ...open, term: t })}>
                              {l}
                            </button>
                          ))}
                        </div>
                        {open.term === "date" && (
                          <label className="banform__label">
                            Блокировка будет снята (сайт снимет её сам в этот день)
                            <input type="date" min={minDate} value={open.until} onChange={(e) => setForm({ ...open, until: e.target.value })} />
                          </label>
                        )}
                        <label className="banform__label">
                          Причина (увидит в кабинете в красной рамке)
                          <textarea rows={3} maxLength={1000} value={open.reason} onChange={(e) => setForm({ ...open, reason: e.target.value })} />
                        </label>
                        <div className="banform__btns">
                          <button
                            className="is-danger"
                            onClick={() => {
                              if (open.term === "date" && !(open.until >= minDate)) return alert("Выберите дату, когда снять блокировку (не раньше завтрашнего дня)");
                              onTimeBan(u, open.term, open.reason, open.term === "date" ? open.until : undefined);
                              setForm(null);
                            }}
                          >
                            Забанить
                          </button>
                          <button onClick={() => setForm(null)}>Отмена</button>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="banform__t">Удалить с сайта навсегда: "{u.name}"</div>
                        <p className="banform__hint">Аккаунт удалится со всего сайта: из счётчиков и благодарностей. С почты {u.email || ""} больше нельзя будет зарегистрироваться. Комментарии останутся как "удалённый пользователь". Отменить нельзя.</p>
                        <label className="banform__label">
                          Комментарий — уйдёт письмом на его почту (можно оставить пустым)
                          <textarea rows={4} maxLength={3000} value={open.reason} onChange={(e) => setForm({ ...open, reason: e.target.value })} />
                        </label>
                        <div className="banform__btns">
                          <button
                            className="is-danger"
                            disabled={busy}
                            onClick={async () => {
                              if (!confirm(`Удалить "${u.name}" навсегда и отправить письмо? Отменить нельзя.`)) return;
                              setBusy(true);
                              await onForever(u, open.reason);
                              setBusy(false);
                              setForm(null);
                            }}
                          >
                            {busy ? "Удаляю…" : "Удалить навсегда и отправить"}
                          </button>
                          <button onClick={() => setForm(null)}>Отмена</button>
                        </div>
                      </>
                    )}
                  </div>
                )}
                {u.confirmed === false && (
                  <div className="auser__unconf">
                    Почта не подтверждена — пользователь не считается в счётчике, не может комментировать и оплачивать. Без подтверждения аккаунт удалится через 7 дней после регистрации.{" "}
                    <button onClick={() => onConfirm(u)}>Подтвердить вручную</button>
                  </div>
                )}
              </div>
              <div className="auser__status">
                <span
                  className={isSub ? "is-sub" : u.subUntil ? "is-ended" : ""}
                >
                  {isSub && isLifetime(u.subUntil)
                    ? "Друг — подписка навсегда"
                    : isSub
                    ? `Платный подписчик до ${d(u.subUntil!)}`
                    : u.subUntil
                      ? `Подписка закончилась ${d(u.subUntil)}`
                      : u.confirmed === false
                        ? "Гость: почта не подтверждена"
                        : "Зарегистрированный пользователь"}
                </span>
                <div className="auser__btns">
                  <button
                    hidden={isLifetime(u.subUntil)}
                    onClick={() =>
                      onSub(
                        u,
                        addMonths(Math.max(now, u.subUntil || 0), 1),
                        `Продлил(а) подписку на месяц: ${u.name}`,
                      )
                    }
                  >
                    +1 месяц
                  </button>
                  {!isLifetime(u.subUntil) && (
                    <button
                      onClick={() =>
                        confirm(`Добавить "${u.name}" в друзья? Подписка навсегда — всё творчество открыто без срока.`) &&
                        onSub(u, LIFETIME, `Добавил(а) в друзья (подписка навсегда): ${u.name}`)
                      }
                    >
                      В друзья (навсегда)
                    </button>
                  )}
                  {isSub && (
                    <button
                      onClick={() =>
                        (!isLifetime(u.subUntil) || confirm(`Убрать "${u.name}" из друзей? Подписка навсегда отменится.`)) &&
                        onSub(u, now - 1000, isLifetime(u.subUntil) ? `Убрал(а) из друзей: ${u.name}` : `Отменил(а) подписку: ${u.name}`)
                      }
                    >
                      {isLifetime(u.subUntil) ? "Убрать из друзей" : "Отменить подписку"}
                    </button>
                  )}
                  {isBan ? (
                    <button onClick={() => confirm(`Снять бан с "${u.name}"?`) && onUnban(u)}>Снять бан</button>
                  ) : (
                    <button className="is-danger" onClick={() => setForm({ id: u.id, kind: "ban", term: "date", until: "", reason: "" })}>
                      Бан…
                    </button>
                  )}
                  <button className="is-danger" onClick={() => setForm({ id: u.id, kind: "forever", term: "date", until: "", reason: "" })}>
                    Удалить навсегда…
                  </button>
                  {banned && <button onClick={() => onBan(u)}>Разрешить комментарии</button>}
                  {isBl && <button onClick={() => onBlock(u)}>Разблокировать</button>}
                  <button className="is-danger" onClick={() => onDelete(u)} title="Удалить без бана: почта останется свободной, письмо не отправится">
                    Удалить без бана
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      )}
    </Sec>
  );
}

function Comments({
  list,
  onPatch,
}: {
  list: (C & { slug: string })[];
  onPatch: (slug: string, id: string, p: Partial<C> | null) => void;
}) {
  const [f, setF] = useState<"reported" | "all" | "hidden">("all");
  const [del, setDel] = useState<string | null>(null);
  const shown = list
    .filter((c) => !c.deleted)
    .filter((c) =>
      f === "all"
        ? true
        : f === "hidden"
          ? c.hidden
          : (c.reports?.length || 0) > 0 && !c.hidden,
    )
    .sort((a, b) => b.created - a.created);
  const title = (slug: string) => {
    if (slug.startsWith("news-"))
      return `новости "${loadNews().find((n) => `news-${n.id}` === slug)?.title || "…"}"`;
    if (slug.startsWith("thanks-")) return "благодарностям";
    const w = allWorks().find((x) => x.slug === slug);
    return w ? `${w.title}${w.part ? ` (${w.part.toLowerCase()})` : ""}` : slug;
  };
  const rep = list.filter(
    (c) => (c.reports?.length || 0) > 0 && !c.hidden && !c.deleted,
  ).length;
  return (
    <Sec title="Комментарии">
      <div className="adm__filters" role="tablist">
        {(
          [
            ["all", "Все"],
            ["reported", `С жалобами (${rep})`],
            ["hidden", "Скрытые"],
          ] as const
        ).map(([id, l]) => (
          <button
            key={id}
            role="tab"
            aria-selected={f === id}
            className={f === id ? "is-on" : ""}
            onClick={() => setF(id)}
          >
            {l}
          </button>
        ))}
      </div>
      <p className="cab__hint">
        Новые сверху. О каждом новом комментарии может приходить сообщение в
        Telegram — подключается во вкладке &quot;Уведомления&quot;.
      </p>
      {shown.length === 0 ? (
        <p className="cab__empty">Пусто.</p>
      ) : (
        <div className="acmts">
          {shown.map((c) => (
            <article
              key={`${c.slug}-${c.id}`}
              className={`acmt ${c.hidden ? "is-hidden" : ""}`}
            >
              <div className="acmt__head">
                <b>{c.name}</b>
                {c.sub && <span className="cmt__sub">★ подписчик</span>}
                <span className="acmt__where">
                  к{" "}
                  <Link
                    href={
                      c.slug.startsWith("news-")
                        ? `/news/${c.slug.slice(5)}/`
                        : c.slug === "thanks-patrons"
                          ? "/thanks/"
                          : c.slug.startsWith("thanks-")
                            ? `/thanks/${c.slug.slice(7)}/`
                            : `/book/${c.slug}/#comments`
                    }
                  >
                    {title(c.slug)}
                  </Link>{" "}
                  · {dt(c.created)}
                </span>
              </div>
              <p className="cmt__text">{c.text}</p>
              <div className="acmt__flags">
                {(c.reports?.length || 0) > 0 && (
                  <span className="cmt__flag">Жалоб: {c.reports!.length}</span>
                )}
                {c.hidden && <span className="cmt__flag">Скрыт</span>}
                {c.demo && <span className="acmt__demo">пример</span>}
              </div>
              <div className="cmt__actions">
                <button
                  onClick={() => onPatch(c.slug, c.id, { hidden: !c.hidden })}
                >
                  {c.hidden ? "Показать" : "Скрыть"}
                </button>
                {(c.reports?.length || 0) > 0 && (
                  <button
                    onClick={() => onPatch(c.slug, c.id, { reports: [] })}
                  >
                    Жалобы не по делу
                  </button>
                )}
                {del === c.id ? (
                  <span className="cmt__confirm">
                    Удалить навсегда?{" "}
                    <button
                      className="is-danger"
                      onClick={() => {
                        onPatch(
                          c.slug,
                          c.id,
                          list.some(
                            (x) => x.slug === c.slug && x.parent === c.id,
                          )
                            ? { deleted: true, text: "" }
                            : null,
                        );
                        setDel(null);
                      }}
                    >
                      Да
                    </button>{" "}
                    <button onClick={() => setDel(null)}>Нет</button>
                  </span>
                ) : (
                  <button onClick={() => setDel(c.id)}>Удалить</button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </Sec>
  );
}

// коротко, чтобы помещалось на телефоне; цвет рамки — как у надписей на сайте
function Settings({
  data,
  onSave,
}: {
  data: AdminData;
  onSave: (s: AdminData["settings"]) => void;
}) {
  const [s, setS] = useState(data.settings);
  const [saved, setSaved] = useState(false);
  const field = (
    k: keyof AdminData["settings"],
    label: string,
    ph: string,
    hint?: string,
  ) => (
    <div className="field">
      <label htmlFor={`as-${k}`}>{label}</label>
      <div className="field__box">
        <input
          id={`as-${k}`}
          value={s[k]}
          placeholder={ph}
          maxLength={120}
          onChange={(e) => (
            setS({ ...s, [k]: e.target.value }),
            setSaved(false)
          )}
        />
      </div>
      {hint && <div className="field__hint">{hint}</div>}
    </div>
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(s);
        setSaved(true);
      }}
    >
      <Sec title="Реквизиты для оплаты">
        <p className="cab__hint">
          Видны на страницах подписки и доната. Пусто — способ показывается без реквизитов.
        </p>
        <div className="aset">
          {field("yoomoney", "Кошелёк ЮMoney", "4100 0000 0000 000")}
          {field("yoomoneyLink", "ЮMoney — ссылка для оплаты картой любого банка (по желанию)", "https://yoomoney.ru/…")}
          {field("card", "Номер карты Альфа-Банка", "2200 0000 0000 0000")}
          {field("tributeSub", "Tribute — ссылка для подписки на месяц", "https://web.tribute.tg/…")}
          {field("tributeSubYear", "Tribute — ссылка для подписки на год", "https://web.tribute.tg/…")}
          {field("tributeDonate", "Tribute — ссылка для донатов", "https://web.tribute.tg/…")}
        </div>
      </Sec>
      <Sec title="Цена подписки">
        <p className="cab__hint">
          Цена на сайте — в долларах. Пусто — 3$ за месяц и 30$ за год. Новая
          цена действует для новых заявок; уже отправленные не меняются. В текстах
          страниц вместо цены можно писать {"{месяц}"} и {"{год}"} — тогда при смене
          цены тексты обновятся сами.
        </p>
        <div className="aset">
          {field("usdMonth", "Долларов за месяц", "3")}
          {field("usdYear", "Долларов за год", "30")}
        </div>
        <p className="cab__hint">
          Сколько рублей переводить картой Мир или на ЮMoney:
        </p>
        <div className="aset">
          {field("rubMonth", "Рублей за месяц", "300")}
          {field("rubYear", "Рублей за год", "3000")}
        </div>
      </Sec>
      <Sec title="Напоминание о продлении">
        <p className="cab__hint">
          За сколько дней до конца подписки начинает мягко мигать кнопка &quot;Продлить подписку&quot;, выделяется счётчик дней под ником и появляется
          напоминание в кабинете. Пусто — 5. В текстах страниц можно написать {"{дней}"} — подставится, например, &quot;5 дней&quot;.
        </p>
        <div className="aset">{field("remindDays", "Дней до конца подписки (1–30)", "5")}</div>
      </Sec>
      <Sec title="Администраторы">
        <ul className="adm__facts">
          <li>
            <b>Автор</b> — всё
          </li>
          <li>
            <b>Алиса</b> — всё; у каждого свой вход, в &quot;Последних действиях&quot;
            видно, кто что сделал
          </li>
        </ul>
      </Sec>
      <div className="adm__save">
        <button className="btn btn--red">
          {saved ? "Сохранено" : "Сохранить настройки"}
        </button>
      </div>
    </form>
  );
}
