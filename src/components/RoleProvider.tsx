"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { roleLabel, type Role } from "@/lib/access";

/*
  Аккаунт посетителя. В прототипе всё хранится только в этом браузере (localStorage):
  настоящей регистрации, паролей и писем здесь нет — их сделает сервер.
  Роль (гость / зарегистрирован / подписчик) выводится из аккаунта:
  нет аккаунта — гость; подписка не истекла — подписчик; иначе — зарегистрирован.
*/

export type LoginVia = "email" | "tg" | "vk";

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
  avatar?: string; // фото 256×256 (в прототипе — внутри браузера)
};

export type Notify = { newBooks: boolean; followed: boolean; subEnd: boolean };

/** 18+: yes — возраст подтверждён; hide — не показывать 18+ вообще; unknown — ещё не спрашивали */
export type AdultPref = "yes" | "hide" | "unknown";

type Ctx = {
  ready: boolean;
  role: Role;
  setRole: (r: Role) => void;
  account: Account | null;
  saveAccount: (a: Account | null) => void;
  logout: () => void;
  adult: AdultPref;
  setAdult: (v: AdultPref) => void;
  follows: string[];
  toggleFollow: (slug: string) => void;
  notify: Notify;
  setNotify: (n: Notify) => void;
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
  adult: "unknown",
  setAdult: () => {},
  follows: [],
  toggleFollow: () => {},
  notify: defaultNotify,
  setNotify: () => {},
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
  ["email", "tg", "vk"].includes((v as Account).via) &&
  // фото — только картинка, сделанная самим сайтом
  ((v as Account).avatar === undefined || /^data:image\/(webp|jpeg|png);base64,/.test(String((v as Account).avatar)));
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
const isNotify = (v: unknown): v is Notify => !!v && typeof v === "object" && "newBooks" in (v as object);

export function roleOf(a: Account | null): Role {
  if (!a) return "guest";
  return a.subUntil && a.subUntil > Date.now() ? "subscriber" : "user";
}

export function demoAccount(via: LoginVia, extra: Partial<Account> = {}): Account {
  const base: Account = {
    name: via === "tg" ? "Читатель из Telegram" : via === "vk" ? "Читатель из ВКонтакте" : "Читатель",
    via,
    created: Date.now(),
    hue: Math.floor(Math.random() * 360),
  };
  if (via === "tg") base.tg = "@reader";
  if (via === "vk") base.vk = "vk.com/reader";
  return { ...base, ...extra };
}

export default function RoleProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [adult, setAdultState] = useState<AdultPref>("unknown");
  const [follows, setFollows] = useState<string[]>([]);
  const [notify, setNotifyState] = useState<Notify>(defaultNotify);

  useEffect(() => {
    let a = read("pg-account", isAccount);
    // переход со старого переключателя ролей прототипа
    try {
      const old = localStorage.getItem("pg-demo-role");
      if (!a && (old === "user" || old === "subscriber")) {
        a = demoAccount("email", { email: "reader@example.com", emailConfirmed: true });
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
    setReady(true);
  }, []);

  const saveAccount = useCallback((a: Account | null) => {
    setAccount(a);
    write("pg-account", a);
  }, []);

  const logout = useCallback(() => saveAccount(null), [saveAccount]);

  // переключатель прототипа: меняет аккаунт так, чтобы получилась нужная роль
  const setRole = useCallback(
    (r: Role) => {
      if (r === "guest") return saveAccount(null);
      const a = account || demoAccount("email", { email: "reader@example.com", emailConfirmed: true });
      saveAccount({ ...a, subUntil: r === "subscriber" ? Date.now() + 30 * DAY : undefined });
    },
    [account, saveAccount],
  );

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
      const next = list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug];
      write("pg-follow", next);
      return next;
    });
  }, []);

  const setNotify = useCallback((n: Notify) => {
    setNotifyState(n);
    write("pg-notify", n);
  }, []);

  return (
    <AccountCtx.Provider
      value={{
        ready,
        role: roleOf(account),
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
      }}
    >
      {children}
    </AccountCtx.Provider>
  );
}

export function RoleSwitcher() {
  const { role, setRole } = useRole();
  const [open, setOpen] = useState(false);
  return (
    <div className={`demo-role ${open ? "is-open" : ""}`}>
      <button className="demo-role__toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        Режим просмотра: <b>{roleLabel[role]}</b>
      </button>
      {open && (
        <div className="demo-role__menu" role="menu">
          <p>Только в прототипе: посмотреть сайт глазами разных посетителей.</p>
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
        </div>
      )}
    </div>
  );
}
