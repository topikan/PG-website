"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { roleLabel, type Role } from "@/lib/access";
import { markHydrated } from "@/lib/overrides";
import { loadContent } from "@/lib/store";
import { isBlocked } from "@/lib/adminData";

/*
  Аккаунт посетителя. В прототипе всё хранится только в этом браузере (localStorage):
  настоящей регистрации, паролей и писем здесь нет — их сделает сервер.
  Роль (гость / зарегистрирован / подписчик) выводится из аккаунта:
  нет аккаунта — гость; подписка не истекла — подписчик; иначе — зарегистрирован.
*/

export type LoginVia = "email" | "tg" | "vk" | "google" | "yandex";

export type Account = {
  name: string;
  email?: string;
  emailConfirmed?: boolean;
  tg?: string; // @username из Telegram
  vk?: string; // имя страницы ВКонтакте
  via: LoginVia;
  created: number;
  subUntil?: number; // до какого момента оплачена подписка
  hue: number; // цвет кружка-аватара, пока нет фото
  code?: string; // номер для комментария к переводу, по нему находят оплату
  avatar?: string; // фото 256×256 (в прототипе — внутри браузера)
};

export type PayMethod = "card" | "yoomoney" | "tg" | "crypto";
export type Payment = {
  id: string;
  months: number;
  amount: number;
  cur?: "RUB" | "USD"; // нет — рубли (старые заявки)
  method: PayMethod;
  sender: string; // как подписан перевод: имя / последние цифры карты / ник
  note?: string;
  receipt?: string; // снимок чека (сжатый)
  created: number;
  status: "pending" | "ok" | "rejected";
  reason?: string; // почему отклонено
  decided?: number;
};

export type Notify = {
  newBooks: boolean;
  followed: boolean;
  subEnd: boolean;
  news?: boolean;
};

/** 18+: yes — возраст подтверждён; hide — не показывать 18+ вообще; unknown — ещё не спрашивали */
export type AdultPref = "yes" | "hide" | "unknown";

type Ctx = {
  ready: boolean;
  role: Role;
  setRole: (r: Role) => void;
  account: Account | null;
  saveAccount: (a: Account | null) => void;
  logout: () => void;
  blocked: boolean;
  adult: AdultPref;
  setAdult: (v: AdultPref) => void;
  follows: string[];
  toggleFollow: (slug: string) => void;
  notify: Notify;
  setNotify: (n: Notify) => void;
  payments: Payment[];
  addPayment: (p: Omit<Payment, "id" | "created" | "status">) => void;
  decidePayment: (id: string, ok: boolean, reason?: string) => void;
  payCode: string;
};

const DAY = 86400000;
const defaultNotify: Notify = { newBooks: true, followed: true, subEnd: true };

const AccountCtx = createContext<Ctx>({
  ready: false,
  role: "guest",
  setRole: () => {},
  account: null,
  saveAccount: () => {},
  logout: () => {},
  blocked: false,
  adult: "unknown",
  setAdult: () => {},
  follows: [],
  toggleFollow: () => {},
  notify: defaultNotify,
  setNotify: () => {},
  payments: [],
  addPayment: () => {},
  decidePayment: () => {},
  payCode: "",
});

export const useAccount = () => useContext(AccountCtx);
export const useRole = () => {
  const { role, setRole } = useContext(AccountCtx);
  return { role, setRole };
};

function read<T>(key: string, check: (v: unknown) => v is T): T | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    return check(v) ? v : null;
  } catch {
    return null;
  }
}
function write(key: string, v: unknown) {
  try {
    if (v === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(v));
  } catch {}
}

const isAccount = (v: unknown): v is Account =>
  !!v &&
  typeof v === "object" &&
  typeof (v as Account).name === "string" &&
  ["email", "tg", "vk", "google", "yandex"].includes((v as Account).via) &&
  // фото — только картинка, сделанная самим сайтом
  ((v as Account).avatar === undefined ||
    /^data:image\/(webp|jpeg|png);base64,/.test(String((v as Account).avatar)));
const isStrings = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");
const isPayments = (v: unknown): v is Payment[] =>
  Array.isArray(v) &&
  v.every((p) => p && typeof p.id === "string" && typeof p.months === "number");
const isNotify = (v: unknown): v is Notify =>
  !!v && typeof v === "object" && "newBooks" in (v as object);

export function roleOf(a: Account | null): Role {
  if (!a) return "guest";
  return a.subUntil && a.subUntil > Date.now() ? "subscriber" : "user";
}

export function demoAccount(
  via: LoginVia,
  extra: Partial<Account> = {},
): Account {
  const base: Account = {
    name:
      via === "tg"
        ? "Читатель из Telegram"
        : via === "vk"
          ? "Читатель из ВКонтакте"
          : via === "google"
            ? "Читатель из Google"
            : via === "yandex"
              ? "Читатель из Яндекса"
              : "Читатель",
    via,
    created: Date.now(),
    hue: Math.floor(Math.random() * 360),
  };
  if (via === "tg") base.tg = "@reader";
  if (via === "vk") base.vk = "vk.com/reader";
  // Google и Яндекс отдают подтверждённую почту (на сервере — через OAuth)
  if (via === "google")
    ((base.email = "reader@gmail.com"), (base.emailConfirmed = true));
  if (via === "yandex")
    ((base.email = "reader@yandex.ru"), (base.emailConfirmed = true));
  return { ...base, ...extra };
}

export default function RoleProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [ready, setReady] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [adult, setAdultState] = useState<AdultPref>("unknown");
  const [follows, setFollows] = useState<string[]>([]);
  const [notify, setNotifyState] = useState<Notify>(defaultNotify);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    // сначала — данные из админки с сервера (вошедший администратор получает полные, с черновиками)
    (async () => {
      let isAdmin = false;
      try {
        isAdmin = !!localStorage.getItem("pg-admin");
      } catch {}
      if (!(isAdmin && (await loadContent(true)))) await loadContent(false);
      init();
    })();
    function init() {
      let a = read("pg-account", isAccount);
      // переход со старого переключателя ролей прототипа
      try {
        const old = localStorage.getItem("pg-demo-role");
        if (!a && (old === "user" || old === "subscriber")) {
          a = demoAccount("email", {
            email: "reader@example.com",
            emailConfirmed: true,
          });
          if (old === "subscriber") a.subUntil = Date.now() + 30 * DAY;
          write("pg-account", a);
        }
        localStorage.removeItem("pg-demo-role");
        const ad = localStorage.getItem("pg-adult");
        if (ad === "yes" || ad === "hide") setAdultState(ad);
      } catch {}
      setAccount(a);
      setFollows(read("pg-follow", isStrings) || []);
      setNotifyState(read("pg-notify", isNotify) || defaultNotify);
      setPayments(read("pg-payments", isPayments) || []);
      markHydrated();
      setReady(true);
    }
  }, []);

  const saveAccount = useCallback((a: Account | null) => {
    setAccount(a);
    write("pg-account", a);
  }, []);

  const logout = useCallback(() => {
    saveAccount(null);
    setPayments([]);
    write("pg-payments", null);
  }, [saveAccount]);

  // переключатель прототипа: меняет аккаунт так, чтобы получилась нужная роль
  const setRole = useCallback(
    (r: Role) => {
      if (r === "guest") return saveAccount(null);
      const a =
        account ||
        demoAccount("email", {
          email: "reader@example.com",
          emailConfirmed: true,
        });
      saveAccount({
        ...a,
        subUntil: r === "subscriber" ? Date.now() + 30 * DAY : undefined,
      });
    },
    [account, saveAccount],
  );

  // заблокированный админом аккаунт видит сайт как гость
  useEffect(() => {
    const check = () => setBlocked(isBlocked(account));
    check();
    window.addEventListener("pg-admin-data", check);
    window.addEventListener("storage", check);
    return () => {
      window.removeEventListener("pg-admin-data", check);
      window.removeEventListener("storage", check);
    };
  }, [account]);

  // класс на <html>: обложки 18+ размываются, пока возраст не подтверждён
  useEffect(() => {
    if (!ready) return;
    document.documentElement.classList.toggle("adult-ok", adult === "yes");
  }, [adult, ready]);

  const setAdult = useCallback((v: AdultPref) => {
    setAdultState(v);
    try {
      if (v === "unknown") localStorage.removeItem("pg-adult");
      else localStorage.setItem("pg-adult", v);
    } catch {}
  }, []);

  const toggleFollow = useCallback((slug: string) => {
    setFollows((list) => {
      const next = list.includes(slug)
        ? list.filter((s) => s !== slug)
        : [...list, slug];
      write("pg-follow", next);
      return next;
    });
  }, []);

  // у каждого аккаунта постоянный код для комментария к переводу
  useEffect(() => {
    if (account && !account.code)
      saveAccount({
        ...account,
        code: `PG-${1000 + Math.floor(Math.random() * 9000)}`,
      });
  }, [account, saveAccount]);

  const addPayment = useCallback(
    (p: Omit<Payment, "id" | "created" | "status">) => {
      setPayments((list) => {
        const next = [
          {
            ...p,
            id: Math.random().toString(36).slice(2, 10),
            created: Date.now(),
            status: "pending" as const,
          },
          ...list,
        ];
        write("pg-payments", next);
        return next;
      });
    },
    [],
  );

  // в прототипе вместо админки: подтвердить или отклонить оплату
  const decidePayment = useCallback(
    (id: string, ok: boolean, reason?: string) => {
      const p = payments.find((x) => x.id === id);
      if (!p || p.status !== "pending") return;
      const next = payments.map((x) =>
        x.id === id
          ? {
              ...x,
              status: ok ? ("ok" as const) : ("rejected" as const),
              reason,
              decided: Date.now(),
            }
          : x,
      );
      setPayments(next);
      write("pg-payments", next);
      if (ok && account) {
        // продление считается от конца текущей подписки, а не от сегодняшнего дня
        const from = Math.max(Date.now(), account.subUntil || 0);
        const d = new Date(from);
        d.setMonth(d.getMonth() + p.months);
        saveAccount({ ...account, subUntil: d.getTime() });
      }
    },
    [payments, account, saveAccount],
  );

  const setNotify = useCallback((n: Notify) => {
    setNotifyState(n);
    write("pg-notify", n);
  }, []);

  return (
    <AccountCtx.Provider
      value={{
        ready,
        role: blocked ? "guest" : roleOf(account),
        blocked,
        setRole,
        account,
        saveAccount,
        logout,
        adult,
        setAdult,
        follows,
        toggleFollow,
        notify,
        setNotify,
        payments,
        addPayment,
        decidePayment,
        payCode: account?.code || "",
      }}
    >
      {blocked && (
        <div className="blocked-note" role="alert">
          Ваш аккаунт заблокирован администратором — сайт доступен как гостю.
          Если это ошибка, напишите автору через «Контакты».{" "}
          <button type="button" onClick={logout}>
            Выйти
          </button>
        </div>
      )}
      {children}
    </AccountCtx.Provider>
  );
}

export function RoleSwitcher() {
  const { role, setRole } = useRole();
  const [open, setOpen] = useState(false);
  const [mod, setMod] = useState(false);
  useEffect(() => {
    try {
      setMod(localStorage.getItem("pg-demo-mod") === "1");
    } catch {}
  }, []);
  // закрывается по Esc и по клику мимо
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const click = (e: MouseEvent) =>
      !(e.target as Element).closest?.(".demo-role") && setOpen(false);
    document.addEventListener("keydown", key);
    document.addEventListener("mousedown", click);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("mousedown", click);
    };
  }, [open]);
  return (
    <div className={`demo-role ${open ? "is-open" : ""}`}>
      <button
        className="demo-role__toggle"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        Режим просмотра: <b>{roleLabel[role]}</b>
      </button>
      {open && (
        <div className="demo-role__menu" role="menu">
          <p>Посмотреть сайт глазами разных посетителей.</p>
          {(Object.keys(roleLabel) as Role[]).map((r) => (
            <button
              key={r}
              role="menuitemradio"
              aria-checked={role === r}
              className={role === r ? "is-active" : ""}
              onClick={() => {
                setRole(r);
                setOpen(false);
              }}
            >
              {roleLabel[r]}
            </button>
          ))}
          <label className="demo-role__mod">
            <input
              type="checkbox"
              checked={mod}
              onChange={(e) => {
                setMod(e.target.checked);
                try {
                  localStorage.setItem(
                    "pg-demo-mod",
                    e.target.checked ? "1" : "0",
                  );
                } catch {}
                window.dispatchEvent(new Event("pg-mod"));
              }}
            />
            Модератор комментариев
          </label>
        </div>
      )}
    </div>
  );
}
