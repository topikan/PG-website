"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { chName, works, slides, type Format, type Work } from "@/data/works";
import { banners } from "@/data/banners";
import { levelOf, type Level } from "@/lib/access";
import { getOverrides, saveOverrides, applyOrder, type Overrides } from "@/lib/overrides";
import { load as loadComments, saveComments, type C } from "@/lib/comments";
import { ADMINS, loadAdmin, saveAdmin, type AdminData, type AdminId, type APay, type AUser } from "@/lib/adminData";
import { months, rub } from "@/data/payment";
import { methodName } from "../sub/Subscribe";
import { useAccount } from "../RoleProvider";
import Avatar from "../account/Avatar";
import Modal from "../Modal";
import { IconBooks, IconChat, IconCheck, IconChevron, IconCrown, IconGear, IconGrid, IconImage, IconUser } from "../Icons";

/*
  Админка (этап 8). Для автора и супруги: подтверждение оплат, пользователи, комментарии,
  доступ к эпизодам, порядок книг, баннеры, уведомления и реквизиты.
  В прототипе всё хранится в этом браузере; вход — без пароля.
*/

const DAY = 86400000;
const dt = (t: number) => new Date(t).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const d = (t: number) => new Date(t).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" }).replace(/ г\.$/, "");
const addMonths = (from: number, n: number) => {
  const x = new Date(from);
  x.setMonth(x.getMonth() + n);
  return x.getTime();
};

const TABS = [
  { id: "overview", label: "Обзор" },
  { id: "payments", label: "Оплаты" },
  { id: "users", label: "Пользователи" },
  { id: "comments", label: "Комментарии" },
  { id: "works", label: "Произведения" },
  { id: "banners", label: "Баннеры" },
  { id: "settings", label: "Настройки" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function useTab(): [Tab, (t: Tab) => void] {
  const [tab, setTab] = useState<Tab>("overview");
  useEffect(() => {
    const read = () => setTab((TABS.find((t) => t.id === window.location.hash.slice(1))?.id as Tab) || "overview");
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const go = (t: Tab) => {
    history.pushState(null, "", `#${t}`);
    setTab(t);
    window.scrollTo({ top: 0 });
  };
  return [tab, go];
}

export default function Admin() {
  const [who, setWho] = useState<AdminId | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const v = localStorage.getItem("pg-admin");
      if (v === "pavel" || v === "wife") setWho(v);
    } catch {}
    setReady(true);
  }, []);
  const login = (id: AdminId | null) => {
    setWho(id);
    try {
      if (id) localStorage.setItem("pg-admin", id);
      else localStorage.removeItem("pg-admin");
    } catch {}
  };
  if (!ready) return <div className="container page"><div className="auth__skeleton" /></div>;
  if (!who) return <AdminLogin onLogin={login} />;
  return <Panel who={who} onLogout={() => login(null)} />;
}

function AdminLogin({ onLogin }: { onLogin: (id: AdminId) => void }) {
  return (
    <div className="container page auth-page">
      <div className="auth-card">
        <h1 className="auth-card__title">Админка</h1>
        <p className="auth__lead">Вход только для автора и его супруги. У каждого свой логин — в журнале видно, кто что подтвердил.</p>
        <div className="auth">
          <button className="btn btn--red auth__submit" onClick={() => onLogin("pavel")}>
            Прототип: войти как Павел
          </button>
          <button className="btn btn--ghost auth__submit" onClick={() => onLogin("wife")}>
            Прототип: войти как супруга
          </button>
          <p className="auth__demo">На настоящем сайте здесь будут почта и пароль, плюс код из Telegram.</p>
        </div>
      </div>
    </div>
  );
}

function Panel({ who, onLogout }: { who: AdminId; onLogout: () => void }) {
  const { account, payments, payCode, decidePayment, saveAccount, role } = useAccount();
  const [data, setData] = useState<AdminData | null>(null);
  const [tab, go] = useTab();
  const [comments, setComments] = useState<Record<string, C[]>>({});

  useEffect(() => {
    setData(loadAdmin());
    const all: Record<string, C[]> = {};
    for (const w of works) all[w.slug] = loadComments(w.slug);
    setComments(all);
  }, []);

  const save = useCallback((next: AdminData) => {
    setData(next);
    saveAdmin(next);
  }, []);
  const log = (next: AdminData, text: string): AdminData => ({ ...next, log: [{ t: Date.now(), who: ADMINS[who], text }, ...next.log].slice(0, 50) });

  // аккаунт из этого браузера — тоже в списках, чтобы проверить весь путь целиком
  const meUser: AUser | null = account
    ? { id: `u${account.created}`, name: account.name, email: account.email, tg: account.tg, vk: account.vk, created: account.created, subUntil: account.subUntil, hue: account.hue, me: true }
    : null;
  const users = useMemo(() => (data ? [...(meUser ? [meUser] : []), ...data.users] : []), [data, meUser]);
  const allPays: APay[] = useMemo(() => {
    if (!data) return [];
    const mine: APay[] = account ? payments.map((p) => ({ ...p, userId: `u${account.created}`, userName: account.name, code: payCode, me: true })) : [];
    return [...mine, ...data.payments].sort((a, b) => b.created - a.created);
  }, [data, payments, account, payCode]);

  if (!data) return <div className="container page"><div className="auth__skeleton" /></div>;

  const pending = allPays.filter((p) => p.status === "pending").length;
  const flatComments = Object.entries(comments).flatMap(([slug, list]) => list.map((c) => ({ ...c, slug })));
  const reported = flatComments.filter((c) => (c.reports?.length || 0) > 0 && !c.hidden && !c.deleted).length;

  const decide = (p: APay, ok: boolean, reason?: string) => {
    if (p.me) {
      decidePayment(p.id, ok, reason);
      save(log(data, `${ok ? "Подтвердил(а)" : "Отклонил(а)"} оплату ${rub(p.amount)} от ${p.userName}`));
      return;
    }
    let next: AdminData = {
      ...data,
      payments: data.payments.map((x) => (x.id === p.id ? { ...x, status: ok ? "ok" : "rejected", reason, decided: Date.now(), decidedBy: ADMINS[who] } : x)),
    };
    if (ok)
      next = {
        ...next,
        users: next.users.map((u) => (u.id === p.userId ? { ...u, subUntil: addMonths(Math.max(Date.now(), u.subUntil || 0), p.months) } : u)),
      };
    save(log(next, `${ok ? "Подтвердил(а)" : "Отклонил(а)"} оплату ${rub(p.amount)} от ${p.userName}`));
  };

  const setSub = (u: AUser, until: number | undefined, text: string) => {
    if (u.me && account) saveAccount({ ...account, subUntil: until });
    else save(log({ ...data, users: data.users.map((x) => (x.id === u.id ? { ...x, subUntil: until } : x)) }, text));
    if (u.me) save(log(data, text));
  };

  const toggleBan = (u: AUser) => {
    const banned = data.bans.includes(u.id);
    save(log({ ...data, bans: banned ? data.bans.filter((b) => b !== u.id) : [...data.bans, u.id] }, `${banned ? "Снял(а) запрет на комментарии" : "Запретил(а) комментарии"}: ${u.name}`));
  };

  const patchComment = (slug: string, id: string, p: Partial<C> | null) => {
    const list = comments[slug] || [];
    const next = p === null ? list.filter((c) => c.id !== id) : list.map((c) => (c.id === id ? { ...c, ...p } : c));
    saveComments(slug, next);
    setComments({ ...comments, [slug]: next });
  };

  const counts: Partial<Record<Tab, number>> = { payments: pending, comments: reported };
  const icons: Partial<Record<Tab, React.ReactNode>> = {
    overview: <IconGrid size={18} />,
    comments: <IconChat size={18} />,
    banners: <IconImage size={18} />,
    payments: <IconCrown size={18} />,
    users: <IconUser size={18} />,
    works: <IconBooks size={18} />,
    settings: <IconGear size={18} />,
  };

  return (
    <div className="container page adm">
      <div className="adm__top">
        <h1 className="page__title">Админка</h1>
        <div className="adm__who">
          Вы вошли как <b>{ADMINS[who]}</b>
          <button className="btn btn--ghost btn--sm" onClick={onLogout}>
            Выйти
          </button>
        </div>
      </div>
      <p className="adm__demo">Прототип: пользователи и оплаты здесь — примеры. Ваш аккаунт из этого браузера тоже в списках, его оплаты подтверждаются по-настоящему.</p>
      <div className="cab">
        <aside className="cab__side adm__side">
          <nav className="cab__nav" aria-label="Разделы админки">
            {TABS.map((t) => (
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
                {!!counts[t.id] && <em className="adm__badge">{counts[t.id]}</em>}
              </a>
            ))}
          </nav>
        </aside>
        <div className="cab__main">
          {tab === "overview" && <Overview users={users} pays={allPays} reported={reported} data={data} go={go} />}
          {tab === "payments" && <Payments pays={allPays} onDecide={decide} />}
          {tab === "users" && <Users users={users} pays={allPays} bans={data.bans} onSub={setSub} onBan={toggleBan} myRole={role} />}
          {tab === "comments" && <Comments list={flatComments} onPatch={patchComment} />}
          {tab === "works" && <WorksAdmin />}
          {tab === "banners" && <Banners />}
          {tab === "settings" && <Settings data={data} onSave={(s) => save(log({ ...data, settings: s }, "Изменил(а) настройки"))} />}
        </div>
      </div>
    </div>
  );
}

function Sec({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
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

function Overview({ users, pays, reported, data, go }: { users: AUser[]; pays: APay[]; reported: number; data: AdminData; go: (t: Tab) => void }) {
  const subs = users.filter((u) => (u.subUntil || 0) > Date.now()).length;
  const pending = pays.filter((p) => p.status === "pending").length;
  const month = pays.filter((p) => p.status === "ok" && Date.now() - (p.decided || 0) < 30 * DAY).reduce((s, p) => s + p.amount, 0);
  const ending = users.filter((u) => u.subUntil && u.subUntil > Date.now() && u.subUntil - Date.now() < 3 * DAY).length;
  // 1 подписчик, 2 подписчика, 5 подписчиков
  const pl = (n: number, one: string, few: string, many: string) => {
    const a = n % 10,
      b = n % 100;
    return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
  };
  const tiles = [
    { n: users.length, l: "зарегистрировано", t: "users" as Tab },
    { n: subs, l: pl(subs, "платный подписчик", "платных подписчика", "платных подписчиков"), t: "users" as Tab },
    { n: pending, l: pl(pending, "оплата на проверке", "оплаты на проверке", "оплат на проверке"), t: "payments" as Tab, hot: pending > 0 },
    { n: reported, l: pl(reported, "жалоба на комментарии", "жалобы на комментарии", "жалоб на комментарии"), t: "comments" as Tab, hot: reported > 0 },
  ];
  return (
    <>
      <div className="tiles">
        {tiles.map((x) => (
          <button key={x.l} className={`tile ${x.hot ? "is-hot" : ""}`} onClick={() => go(x.t)}>
            <span className="tile__n">{x.n}</span>
            <span className="tile__l">{x.l}</span>
          </button>
        ))}
      </div>
      <Sec title="Сводка">
        <ul className="adm__facts">
          <li>Подтверждено оплат за 30 дней: <b>{rub(month)}</b></li>
          <li>Подписка заканчивается в ближайшие 3 дня: <b>{ending}</b> — им уже ушло напоминание</li>
          <li>
            Уведомления о новых оплатах:{" "}
            <b>{[data.settings.tgPavel && `Павел (${data.settings.tgPavel})`, data.settings.tgWife && `супруга (${data.settings.tgWife})`].filter(Boolean).join(", ") || "не настроены"}</b>{" "}
            — <button className="adm__link" onClick={() => go("settings")}>настроить</button>
          </li>
        </ul>
      </Sec>
      <Sec title="Последние действия">
        {data.log.length === 0 ? (
          <p className="cab__empty">Пока пусто. Здесь будет видно, кто из вас что подтвердил и изменил.</p>
        ) : (
          <ol className="adm__log">
            {data.log.slice(0, 12).map((l, i) => (
              <li key={i}>
                <time>{dt(l.t)}</time> <b>{l.who}</b> {l.text}
              </li>
            ))}
          </ol>
        )}
      </Sec>
    </>
  );
}

const REASONS = [
  "Перевод не найден. Проверьте сумму и реквизиты.",
  "Сумма меньше нужной. Доплатите разницу и отправьте заявку ещё раз.",
  "Не удалось понять, чей это перевод. Напишите в поддержку.",
];

function Payments({ pays, onDecide }: { pays: APay[]; onDecide: (p: APay, ok: boolean, reason?: string) => void }) {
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
          <button key={id} role="tab" aria-selected={f === id} className={f === id ? "is-on" : ""} onClick={() => setF(id)}>
            {label}
          </button>
        ))}
      </div>
      <p className="cab__hint">Сверьте перевод в банке или кошельке по коду, сумме и имени отправителя, потом нажмите «Подтвердить» — подписка включится сразу, человеку придёт уведомление.</p>
      {list.length === 0 ? (
        <p className="cab__empty">{f === "pending" ? "Новых оплат нет." : "Пусто."}</p>
      ) : (
        <div className="apays">
          {list.map((p) => (
            <article key={p.id} className={`apay is-${p.status}`}>
              <div className="apay__main">
                <div className="apay__sum">
                  {rub(p.amount)} <span>за {p.months} {months(p.months)}</span>
                </div>
                <div className="apay__who">
                  {p.userName} {p.me && <em>(вы)</em>} · код <b>{p.code}</b>
                </div>
                <dl className="apay__dl">
                  <dt>Способ</dt>
                  <dd>{methodName(p.method)}</dd>
                  <dt>Отправитель</dt>
                  <dd>{p.sender}</dd>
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
                      <dt>{p.status === "ok" ? "Подтвердил(а)" : "Отклонил(а)"}</dt>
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
                  <button className="apay__receipt" onClick={() => setReceipt(p.receipt!)} aria-label="Открыть чек">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.receipt} alt="" />
                  </button>
                ) : (
                  <span className="apay__noreceipt">Чек не приложен</span>
                )}
                {p.status === "pending" &&
                  (rejecting === p.id ? (
                    <div className="apay__reject">
                      <select value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Причина отказа">
                        {REASONS.map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                      <div className="apay__btns">
                        <button className="btn btn--ghost btn--sm" onClick={() => setRejecting(null)}>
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
                      <button className="btn btn--ok btn--sm" onClick={() => onDecide(p, true)}>
                        <IconCheck size={16} /> Подтвердить
                      </button>
                      <button className="btn btn--ghost btn--sm" onClick={() => (setRejecting(p.id), setReason(REASONS[0]))}>
                        Отклонить
                      </button>
                    </div>
                  ))}
                {p.status !== "pending" && <span className={`pays__status`}>{p.status === "ok" ? "Подтверждено" : "Отклонено"}</span>}
              </div>
            </article>
          ))}
        </div>
      )}
      {receipt && (
        <Modal title="Чек" onClose={() => setReceipt(null)} className="modal--receipt">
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
  onSub,
  onBan,
  myRole,
}: {
  users: AUser[];
  pays: APay[];
  bans: string[];
  onSub: (u: AUser, until: number | undefined, text: string) => void;
  onBan: (u: AUser) => void;
  myRole: string;
}) {
  const [q, setQ] = useState("");
  const [f, setF] = useState<"all" | "sub" | "free">("all");
  const now = Date.now();
  const list = users.filter((u) => {
    const s = `${u.name} ${u.email || ""} ${u.tg || ""} ${u.vk || ""}`.toLowerCase();
    const isSub = (u.subUntil || 0) > now;
    return s.includes(q.trim().toLowerCase()) && (f === "all" || (f === "sub" ? isSub : !isSub));
  });
  return (
    <Sec title="Пользователи" right={<span className="adm__count">{list.length}</span>}>
      <div className="adm__tools">
        <input className="adm__search" placeholder="Поиск: имя, почта, Telegram, ВК" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Поиск пользователей" />
        <div className="adm__filters" role="tablist">
          {(
            [
              ["all", "Все"],
              ["sub", "Подписчики"],
              ["free", "Посетители"],
            ] as const
          ).map(([id, l]) => (
            <button key={id} role="tab" aria-selected={f === id} className={f === id ? "is-on" : ""} onClick={() => setF(id)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="ausers">
        {list.map((u) => {
          const isSub = (u.subUntil || 0) > now;
          const banned = bans.includes(u.id);
          const paid = pays.filter((p) => p.userId === u.id && p.status === "ok").reduce((s, p) => s + p.amount, 0);
          return (
            <article key={u.id} className="auser">
              <Avatar account={u} sub={isSub || (u.me && myRole === "subscriber")} size={40} />
              <div className="auser__main">
                <div className="auser__name">
                  {u.name} {u.me && <em>(вы)</em>} {banned && <span className="auser__ban">без комментариев</span>}
                </div>
                <div className="auser__contacts">{[u.email, u.tg, u.vk].filter(Boolean).join(" · ") || "—"}</div>
                <div className="auser__meta">
                  С нами с {d(u.created)} · оплачено {rub(paid)}
                </div>
              </div>
              <div className="auser__status">
                <span className={isSub ? "is-sub" : u.subUntil ? "is-ended" : ""}>
                  {isSub ? `Подписчик до ${d(u.subUntil!)}` : u.subUntil ? `Подписка закончилась ${d(u.subUntil)}` : "Посетитель"}
                </span>
                <div className="auser__btns">
                  <button onClick={() => onSub(u, addMonths(Math.max(now, u.subUntil || 0), 1), `Продлил(а) подписку на месяц: ${u.name}`)}>+1 месяц</button>
                  {isSub && <button onClick={() => onSub(u, now - 1000, `Отменил(а) подписку: ${u.name}`)}>Отменить подписку</button>}
                  <button className={banned ? "" : "is-danger"} onClick={() => onBan(u)}>
                    {banned ? "Разрешить комментарии" : "Запретить комментарии"}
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

function Comments({ list, onPatch }: { list: (C & { slug: string })[]; onPatch: (slug: string, id: string, p: Partial<C> | null) => void }) {
  const [f, setF] = useState<"reported" | "all" | "hidden">("all");
  const [del, setDel] = useState<string | null>(null);
  const shown = list
    .filter((c) => !c.deleted)
    .filter((c) => (f === "all" ? true : f === "hidden" ? c.hidden : (c.reports?.length || 0) > 0 && !c.hidden))
    .sort((a, b) => b.created - a.created);
  const title = (slug: string) => {
    const w = works.find((x) => x.slug === slug);
    return w ? `${w.title}${w.part ? ` (${w.part.toLowerCase()})` : ""}` : slug;
  };
  const rep = list.filter((c) => (c.reports?.length || 0) > 0 && !c.hidden && !c.deleted).length;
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
          <button key={id} role="tab" aria-selected={f === id} className={f === id ? "is-on" : ""} onClick={() => setF(id)}>
            {l}
          </button>
        ))}
      </div>
      <p className="cab__hint">Новые сверху. На настоящем сайте о каждом новом комментарии придёт письмо на почту из «Настроек».</p>
      {shown.length === 0 ? (
        <p className="cab__empty">Пусто.</p>
      ) : (
        <div className="acmts">
          {shown.map((c) => (
            <article key={`${c.slug}-${c.id}`} className={`acmt ${c.hidden ? "is-hidden" : ""}`}>
              <div className="acmt__head">
                <b>{c.name}</b>
                {c.sub && <span className="cmt__sub">★ подписчик</span>}
                <span className="acmt__where">
                  к <Link href={`/book/${c.slug}/#comments`}>{title(c.slug)}</Link> · {dt(c.created)}
                </span>
              </div>
              <p className="cmt__text">{c.text}</p>
              <div className="acmt__flags">
                {(c.reports?.length || 0) > 0 && <span className="cmt__flag">Жалоб: {c.reports!.length}</span>}
                {c.hidden && <span className="cmt__flag">Скрыт</span>}
                {c.demo && <span className="acmt__demo">пример</span>}
              </div>
              <div className="cmt__actions">
                <button onClick={() => onPatch(c.slug, c.id, { hidden: !c.hidden })}>{c.hidden ? "Показать" : "Скрыть"}</button>
                {(c.reports?.length || 0) > 0 && <button onClick={() => onPatch(c.slug, c.id, { reports: [] })}>Жалобы не по делу</button>}
                {del === c.id ? (
                  <span className="cmt__confirm">
                    Удалить навсегда?{" "}
                    <button
                      className="is-danger"
                      onClick={() => {
                        onPatch(c.slug, c.id, list.some((x) => x.slug === c.slug && x.parent === c.id) ? { deleted: true, text: "" } : null);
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
const LEVELS: [Level, string][] = [
  ["guest", "Всем"],
  ["user", "Регистрация"],
  ["sub", "Подписка"],
  ["paper", "Только бумага"],
];
const fmtName: Record<Format, string> = { text: "Текст", audio: "Аудио", video: "Видео" };

function WorksAdmin() {
  const [o, setO] = useState<Overrides>({});
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => setO(getOverrides()), []);
  const upd = (next: Overrides) => {
    setO(next);
    saveOverrides(next);
  };
  const ordered = applyOrder(works, o.order);
  const move = (i: number, dir: -1 | 1) => {
    const list = ordered.map((w) => w.slug);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    upd({ ...o, order: list });
  };

  return (
    <Sec title="Произведения">
      <p className="cab__hint">
        Порядок здесь — это порядок на главной. Нажмите на произведение, чтобы поменять доступ к эпизодам: «Всем», «Регистрация» (после бесплатной регистрации), «Подписка» или «Только бумага». Надписи под эпизодами на сайте поменяются сами.
      </p>
      <ol className="aworks">
        {ordered.map((w, i) => {
          const edited = Object.keys(o.access || {}).some((k) => k.startsWith(`${w.slug}/`));
          return (
            <li key={w.slug} className={`awork ${open === w.slug ? "is-open" : ""}`}>
              <div className="awork__row">
                <span className="awork__n">{i + 1}</span>
                <button className="awork__name" onClick={() => setOpen(open === w.slug ? null : w.slug)} aria-expanded={open === w.slug}>
                  {w.title}
                  {w.part ? ` (${w.part.toLowerCase()})` : ""}
                  {w.adult && <span className="awork__tag">18+</span>}
                  {edited && <span className="awork__tag awork__tag--ed">доступ изменён</span>}
                </button>
                <div className="awork__move">
                  <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Выше">
                    <IconChevron dir="up" size={18} />
                  </button>
                  <button onClick={() => move(i, 1)} disabled={i === ordered.length - 1} aria-label="Ниже">
                    <IconChevron dir="down" size={18} />
                  </button>
                </div>
              </div>
              {open === w.slug && <AccessEditor w={w} o={o} onChange={upd} />}
            </li>
          );
        })}
      </ol>
      {o.order && (
        <button className="btn btn--ghost btn--sm" onClick={() => upd({ ...o, order: undefined })}>
          Вернуть исходный порядок
        </button>
      )}
    </Sec>
  );
}

function AccessEditor({ w, o, onChange }: { w: Work; o: Overrides; onChange: (o: Overrides) => void }) {
  const chapters = w.chapters || [];
  const formats = (["text", "audio", "video"] as Format[]).filter((f) => chapters.some((c) => c.formats.includes(f)));
  if (!chapters.length) return <p className="cab__empty awork__body">Эпизодов пока нет.</p>;
  const set = (slug: string, f: Format, v: Level) => {
    const k = `${w.slug}/${slug}`;
    onChange({ ...o, access: { ...(o.access || {}), [k]: { ...(o.access?.[k] || {}), [f]: v } } });
  };
  const reset = () => {
    const access = { ...(o.access || {}) };
    for (const k of Object.keys(access)) if (k.startsWith(`${w.slug}/`)) delete access[k];
    onChange({ ...o, access });
  };
  return (
    <div className="awork__body">
      <div className="aacc" style={{ ["--cols" as string]: formats.length }}>
        <div className="aacc__row aacc__row--head">
          <span>Эпизод</span>
          {formats.map((f) => (
            <span key={f}>{fmtName[f]}</span>
          ))}
        </div>
        {chapters.map((c) => (
          <div key={c.slug} className="aacc__row">
            <span className="aacc__name">{chName(c)}</span>
            {formats.map((f) =>
              c.formats.includes(f) ? (
                <select
                  key={f}
                  value={levelOf(w, c, f)}
                  onChange={(e) => set(c.slug, f, e.target.value as Level)}
                  className={`aacc__sel lv-${levelOf(w, c, f)}`}
                  aria-label={`${chName(c)} — ${fmtName[f]}`}
                >
                  {LEVELS.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              ) : (
                <span key={f} className="aacc__none">
                  нет
                </span>
              ),
            )}
          </div>
        ))}
      </div>
      <div className="awork__foot">
        <Link href={`/book/${w.slug}/`} className="btn btn--ghost btn--sm">
          Открыть на сайте
        </Link>
        <button className="btn btn--ghost btn--sm" onClick={reset}>
          Вернуть доступ как в документе
        </button>
      </div>
    </div>
  );
}

function Banners() {
  const [o, setO] = useState<Overrides>({});
  useEffect(() => setO(getOverrides()), []);
  const upd = (next: Overrides) => {
    setO(next);
    saveOverrides(next);
  };
  const slideOn = (slug: string) => !(o.slidesOff || []).includes(slug);
  const bannerOn = (id: string, hidden?: boolean) => (hidden ? (o.bannersOn || []).includes(id) : !(o.bannersOff || []).includes(id));
  return (
    <>
      <Sec title="Слайдер в шапке">
        <p className="cab__hint">Хотя бы один слайд остаётся включённым.</p>
        <div className="abans">
          {slides.map((s) => (
            <label key={s.slug} className="toggle">
              <input
                type="checkbox"
                role="switch"
                checked={slideOn(s.slug)}
                onChange={(e) => {
                  const off = new Set(o.slidesOff || []);
                  if (e.target.checked) off.delete(s.slug);
                  else if (slides.length - off.size > 1) off.add(s.slug);
                  upd({ ...o, slidesOff: [...off] });
                }}
              />
              <span className="toggle__ui" aria-hidden />
              <span className="toggle__text">
                {s.kicker}: {s.title}
              </span>
            </label>
          ))}
        </div>
      </Sec>
      <Sec title="Баннеры на главной">
        <div className="abans">
          {banners.map((b) => (
            <label key={b.id} className="toggle">
              <input
                type="checkbox"
                role="switch"
                checked={bannerOn(b.id, b.hidden)}
                onChange={(e) => {
                  if (b.hidden) {
                    const on = new Set(o.bannersOn || []);
                    if (e.target.checked) on.add(b.id);
                    else on.delete(b.id);
                    upd({ ...o, bannersOn: [...on] });
                  } else {
                    const off = new Set(o.bannersOff || []);
                    if (e.target.checked) off.delete(b.id);
                    else off.add(b.id);
                    upd({ ...o, bannersOff: [...off] });
                  }
                }}
              />
              <span className="toggle__ui" aria-hidden />
              <span className="toggle__text">
                {b.title}
                <small>{b.text}</small>
              </span>
            </label>
          ))}
        </div>
        <p className="cab__hint">Новые баннеры с картинками добавим вместе с загрузкой файлов на сервере.</p>
      </Sec>
    </>
  );
}

function Settings({ data, onSave }: { data: AdminData; onSave: (s: AdminData["settings"]) => void }) {
  const [s, setS] = useState(data.settings);
  const [saved, setSaved] = useState(false);
  const field = (k: keyof AdminData["settings"], label: string, ph: string, hint?: string) => (
    <div className="field">
      <label htmlFor={`as-${k}`}>{label}</label>
      <div className="field__box">
        <input id={`as-${k}`} value={s[k]} placeholder={ph} maxLength={120} onChange={(e) => (setS({ ...s, [k]: e.target.value }), setSaved(false))} />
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
          {field("tgPavel", "Telegram Павла", "@username", "Новые оплаты, жалобы на комментарии")}
          {field("tgWife", "Telegram супруги", "@username", "Новые оплаты — чтобы подтверждать")}
          {field("emailComments", "Почта для новых комментариев", "name@mail.ru", "Письмо о каждом новом комментарии")}
        </div>
      </Sec>
      <Sec title="Реквизиты для оплаты">
        <p className="adm__warn">Прототип: сохраняется только в этом браузере. На тестовом сайте настоящие номера лучше не вводить.</p>
        <div className="aset">
          {field("card", "Номер карты Мир", "2200 0000 0000 0000")}
          {field("yoomoney", "Кошелёк ЮMoney", "4100 0000 0000 000")}
          {field("donateBot", "Ссылка на донат-бота", "https://t.me/…")}
        </div>
      </Sec>
      <Sec title="Администраторы">
        <ul className="adm__facts">
          <li>
            <b>Павел</b> — всё
          </li>
          <li>
            <b>Супруга</b> — всё; у каждого свой вход, в «Последних действиях» видно, кто что сделал
          </li>
        </ul>
      </Sec>
      <div className="adm__save">
        <button className="btn btn--red">{saved ? "Сохранено" : "Сохранить настройки"}</button>
      </div>
    </form>
  );
}

