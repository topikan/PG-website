"use client";

import { keepPanelInView } from "@/lib/ui";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { allWorks } from "@/lib/catalog";
import WorksEditor from "./WorksEditor";
import BannersEditor from "./BannersEditor";
import ShopEditor from "./ShopEditor";
import NewsEditor from "./NewsEditor";
import { loadNews } from "@/lib/news";
import { load as loadComments, saveComments, type C } from "@/lib/comments";
import {
  ADMINS,
  loadAdmin,
  saveAdmin,
  savePublicSettings,
  type AdminData,
  type AdminId,
  type APay,
  type AUser,
} from "@/lib/adminData";
import { loadContent } from "@/lib/store";
import { money, months, rub } from "@/data/payment";
import { methodName } from "../sub/Subscribe";
import { useAccount } from "../RoleProvider";
import Avatar from "../account/Avatar";
import Modal from "../Modal";
import {
  IconBag,
  IconBell,
  IconBooks,
  IconChat,
  IconCheck,
  IconCrown,
  IconGear,
  IconGrid,
  IconImage,
  IconUser,
} from "../Icons";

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
  { id: "banners", label: "Баннеры" },
  { id: "shop", label: "Магазин" },
  { id: "settings", label: "Настройки" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function useTab(): [Tab, (t: Tab) => void] {
  const [tab, setTab] = useState<Tab>("overview");
  useEffect(() => {
    const read = () =>
      setTab(
        (TABS.find((t) => t.id === window.location.hash.slice(1))?.id as Tab) ||
          "overview",
      );
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  // смена вкладки без рывков: страница остаётся на месте; только если начало раздела уехало вверх за экран —
  // мягко возвращаем к началу раздела (а не к самому верху сайта)
  const go = (t: Tab) => {
    history.replaceState(null, "", `#${t}`);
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
          if (j.role === "pavel" || j.role === "wife") {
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
  return (
    <div className="container page auth-page">
      <div className="auth-card">
        <h1 className="auth-card__title">Админка</h1>
        <p className="auth__lead">
          Вход только для автора и его супруги. У каждого свой логин — в журнале
          видно, кто что сделал.
        </p>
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

function Panel({ who, onLogout }: { who: AdminId; onLogout: () => void }) {
  const {
    account,
    payments,
    payCode,
    decidePayment,
    saveAccount,
    role,
    logout,
  } = useAccount();
  const [data, setData] = useState<AdminData | null>(null);
  const [tab, go] = useTab();
  const [comments, setComments] = useState<Record<string, C[]>>({});

  useEffect(() => {
    setData(loadAdmin());
    const all: Record<string, C[]> = {};
    for (const w of allWorks()) all[w.slug] = loadComments(w.slug);
    for (const n of loadNews())
      all[`news-${n.id}`] = loadComments(`news-${n.id}`, false);
    setComments(all);
  }, []);

  const save = useCallback((next: AdminData) => {
    setData(next);
    saveAdmin(next);
  }, []);
  const log = (next: AdminData, text: string): AdminData => ({
    ...next,
    log: [{ t: Date.now(), who: ADMINS[who], text }, ...next.log].slice(0, 50),
  });

  // аккаунт из этого браузера — тоже в списках, чтобы проверить весь путь целиком
  const meUser: AUser | null = account
    ? {
        id: `u${account.created}`,
        name: account.name,
        email: account.email,
        tg: account.tg,
        vk: account.vk,
        created: account.created,
        subUntil: account.subUntil,
        hue: account.hue,
        me: true,
      }
    : null;
  const users = useMemo(
    () => (data ? [...(meUser ? [meUser] : []), ...data.users] : []),
    [data, meUser],
  );
  const allPays: APay[] = useMemo(() => {
    if (!data) return [];
    const mine: APay[] = account
      ? payments.map((p) => ({
          ...p,
          userId: `u${account.created}`,
          userName: account.name,
          code: payCode,
          me: true,
        }))
      : [];
    return [...mine, ...data.payments].sort((a, b) => b.created - a.created);
  }, [data, payments, account, payCode]);

  if (!data)
    return (
      <div className="container page">
        <div className="auth__skeleton" />
      </div>
    );

  const pending = allPays.filter((p) => p.status === "pending").length;
  const flatComments = Object.entries(comments).flatMap(([slug, list]) =>
    list.map((c) => ({ ...c, slug })),
  );
  const reported = flatComments.filter(
    (c) => (c.reports?.length || 0) > 0 && !c.hidden && !c.deleted,
  ).length;

  const decide = (p: APay, ok: boolean, reason?: string) => {
    if (p.me) {
      decidePayment(p.id, ok, reason);
      save(
        log(
          data,
          `${ok ? "Подтвердил(а)" : "Отклонил(а)"} оплату ${money(p.amount, p.cur)} от ${p.userName}`,
        ),
      );
      return;
    }
    let next: AdminData = {
      ...data,
      payments: data.payments.map((x) =>
        x.id === p.id
          ? {
              ...x,
              status: ok ? "ok" : "rejected",
              reason,
              decided: Date.now(),
              decidedBy: ADMINS[who],
            }
          : x,
      ),
    };
    if (ok)
      next = {
        ...next,
        users: next.users.map((u) =>
          u.id === p.userId
            ? {
                ...u,
                subUntil: addMonths(
                  Math.max(Date.now(), u.subUntil || 0),
                  p.months,
                ),
              }
            : u,
        ),
      };
    save(
      log(
        next,
        `${ok ? "Подтвердил(а)" : "Отклонил(а)"} оплату ${money(p.amount, p.cur)} от ${p.userName}`,
      ),
    );
  };

  const setSub = (u: AUser, until: number | undefined, text: string) => {
    if (u.me && account) saveAccount({ ...account, subUntil: until });
    else
      save(
        log(
          {
            ...data,
            users: data.users.map((x) =>
              x.id === u.id ? { ...x, subUntil: until } : x,
            ),
          },
          text,
        ),
      );
    if (u.me) save(log(data, text));
  };

  const toggleBan = (u: AUser) => {
    const banned = data.bans.includes(u.id);
    save(
      log(
        {
          ...data,
          bans: banned
            ? data.bans.filter((b) => b !== u.id)
            : [...data.bans, u.id],
        },
        `${banned ? "Снял(а) запрет на комментарии" : "Запретил(а) комментарии"}: ${u.name}`,
      ),
    );
  };

  const toggleBlock = (u: AUser) => {
    const on = data.blocked.some((b) => b.id === u.id);
    if (
      !on &&
      !confirm(
        `Заблокировать «${u.name}»? Пользователь не сможет войти и будет видеть сайт как гость.`,
      )
    )
      return;
    save(
      log(
        {
          ...data,
          blocked: on
            ? data.blocked.filter((b) => b.id !== u.id)
            : [
                ...data.blocked,
                { id: u.id, name: u.name, email: u.email, t: Date.now() },
              ],
        },
        `${on ? "Разблокировал(а)" : "Заблокировал(а)"}: ${u.name}`,
      ),
    );
  };

  // удалить пользователя: аккаунт, оплаты, комментарии (комментарии превращаются в «удалён», чтобы не рвать ветки ответов)
  const removeUser = (u: AUser) => {
    if (
      !confirm(
        `Удалить пользователя «${u.name}» навсегда? Аккаунт, его оплаты и комментарии будут удалены. Отменить нельзя.`,
      )
    )
      return;
    const nextComments: Record<string, C[]> = {};
    for (const [slug, list] of Object.entries(comments)) {
      if (!list.some((c) => c.authorId === u.id)) continue;
      nextComments[slug] = list.map((c) =>
        c.authorId === u.id
          ? { ...c, deleted: true, text: "", avatar: undefined }
          : c,
      );
      saveComments(slug, nextComments[slug]);
    }
    setComments({ ...comments, ...nextComments });
    const next = log(
      {
        ...data,
        users: data.users.filter((x) => x.id !== u.id),
        payments: data.payments.filter((p) => p.userId !== u.id),
        bans: data.bans.filter((b) => b !== u.id),
        blocked: data.blocked.filter((b) => b.id !== u.id),
      },
      `Удалил(а) пользователя: ${u.name}`,
    );
    save(next);
    if (u.me) logout();
  };

  const patchComment = (slug: string, id: string, p: Partial<C> | null) => {
    const list = comments[slug] || [];
    const next =
      p === null
        ? list.filter((c) => c.id !== id)
        : list.map((c) => (c.id === id ? { ...c, ...p } : c));
    saveComments(slug, next);
    setComments({ ...comments, [slug]: next });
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
            {TABS.filter((t) => t.id !== "news" || who === "pavel").map((t) => (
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
              bans={data.bans}
              blocked={data.blocked.map((b) => b.id)}
              onSub={setSub}
              onBan={toggleBan}
              onBlock={toggleBlock}
              onDelete={removeUser}
              myRole={role}
            />
          )}
          {tab === "comments" && (
            <Comments list={flatComments} onPatch={patchComment} />
          )}
          {tab === "works" && <WorksEditor />}
          {tab === "banners" && <BannersEditor />}
          {tab === "shop" && (
            <ShopEditor onLog={(text) => save(log(data, text))} />
          )}
          {tab === "news" &&
            (who === "pavel" ? (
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
  const subs = users.filter((u) => (u.subUntil || 0) > Date.now()).length;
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
      u.subUntil - Date.now() < 3 * DAY,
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
            Подписка заканчивается в ближайшие 3 дня: <b>{ending}</b> — им уже
            ушло напоминание
          </li>
          <li>
            Уведомления о новых оплатах:{" "}
            <b>
              {[
                data.settings.tgPavel && `Павел (${data.settings.tgPavel})`,
                data.settings.tgWife && `супруга (${data.settings.tgWife})`,
              ]
                .filter(Boolean)
                .join(", ") || "не настроены"}
            </b>{" "}
            —{" "}
            <button className="adm__link" onClick={() => go("settings")}>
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
  const [list, setList] = useState<{ t: number; who: string; text: string }[] | null>(null);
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
        <p className="cab__empty">Пока пусто. Здесь видно, кто из вас что добавил, изменил и подтвердил.</p>
      ) : (
        <>
          <ol className="adm__log">
            {shown.map((l, i) => (
              <li key={i}>
                <time>{dt(l.t)}</time> <b>{l.who.replace(/ \(.*\)$/, "")}</b> {l.text}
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
        потом нажмите «Подтвердить» — подписка включится сразу, человеку придёт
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
                {p.receipt ? (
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
  myRole: string;
}) {
  const [q, setQ] = useState("");
  const [f, setF] = useState<"all" | "sub" | "free" | "blocked">("all");
  const now = Date.now();
  const list = users.filter((u) => {
    const s =
      `${u.name} ${u.email || ""} ${u.tg || ""} ${u.vk || ""}`.toLowerCase();
    const isSub = (u.subUntil || 0) > now;
    const isBl = blocked.includes(u.id);
    return (
      s.includes(q.trim().toLowerCase()) &&
      (f === "all" ||
        (f === "blocked" ? isBl : !isBl && (f === "sub" ? isSub : !isSub)))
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
              ["free", "Зарегистрированные"],
              ["blocked", "Заблокированные"],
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
      <div className="ausers">
        {list.map((u) => {
          const isSub = (u.subUntil || 0) > now;
          const banned = bans.includes(u.id);
          const isBl = blocked.includes(u.id);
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
              </div>
              <div className="auser__status">
                <span
                  className={isSub ? "is-sub" : u.subUntil ? "is-ended" : ""}
                >
                  {isSub
                    ? `Платный подписчик до ${d(u.subUntil!)}`
                    : u.subUntil
                      ? `Подписка закончилась ${d(u.subUntil)}`
                      : "Зарегистрированный пользователь"}
                </span>
                <div className="auser__btns">
                  <button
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
                  {isSub && (
                    <button
                      onClick={() =>
                        onSub(u, now - 1000, `Отменил(а) подписку: ${u.name}`)
                      }
                    >
                      Отменить подписку
                    </button>
                  )}
                  <button
                    className={banned ? "" : "is-danger"}
                    onClick={() => onBan(u)}
                  >
                    {banned ? "Разрешить комментарии" : "Запретить комментарии"}
                  </button>
                  <button
                    className={isBl ? "" : "is-danger"}
                    onClick={() => onBlock(u)}
                  >
                    {isBl ? "Разблокировать" : "Заблокировать"}
                  </button>
                  <button className="is-danger" onClick={() => onDelete(u)}>
                    Удалить
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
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
      return `новости «${loadNews().find((n) => `news-${n.id}` === slug)?.title || "…"}»`;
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
        Новые сверху. На настоящем сайте о каждом новом комментарии придёт
        письмо на почту из «Настроек».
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
                        ? `/news/#${c.slug.slice(5)}`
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
      <Sec title="Уведомления">
        <div className="aset">
          {field(
            "tgPavel",
            "Telegram Павла",
            "@username",
            "Новые оплаты, жалобы на комментарии",
          )}
          {field(
            "tgWife",
            "Telegram супруги",
            "@username",
            "Новые оплаты — чтобы подтверждать",
          )}
          {field(
            "emailComments",
            "Почта для новых комментариев",
            "name@mail.ru",
            "Письмо о каждом новом комментарии",
          )}
        </div>
      </Sec>
      <Sec title="Реквизиты для оплаты">
        <p className="adm__warn">
          Настоящие реквизиты впишем при запуске сайта.
        </p>
        <div className="aset">
          {field("card", "Номер карты Мир", "2200 0000 0000 0000")}
          {field("yoomoney", "Кошелёк ЮMoney", "4100 0000 0000 000")}
          {field("donateBot", "Ссылка на донат-бота", "https://t.me/…")}
        </div>
        <p className="cab__hint">
          Цена подписки на сайте — 3$ в месяц и 30$ в год. Сколько рублей
          переводить картой Мир или на ЮMoney:
        </p>
        <div className="aset">
          {field("rubMonth", "Рублей за месяц", "300")}
          {field("rubYear", "Рублей за год", "3000")}
        </div>
      </Sec>
      <Sec title="Администраторы">
        <ul className="adm__facts">
          <li>
            <b>Павел</b> — всё
          </li>
          <li>
            <b>Супруга</b> — всё; у каждого свой вход, в «Последних действиях»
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
