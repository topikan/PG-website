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
import { api } from "@/lib/api";
import { setMyLikes } from "@/lib/likes";
import { flushPlaces, pullPlaces, setPlacesUser } from "@/lib/places";

/*
  Аккаунт посетителя — на сервере (/api/me): почта, ник, подписка, оплаты, книги, за которыми следит.
  Роль (гость / зарегистрирован / подписчик): нет аккаунта — гость; подписка не истекла — подписчик; иначе — зарегистрирован.
  Сайт показывает роль для удобства, но что открыть — решает сервер.
*/

export type LoginVia = "email" | "tg" | "vk" | "google" | "yandex";

export type Account = {
  id: number;
  name: string; // ник
  email?: string;
  emailConfirmed?: boolean;
  twofa?: boolean; // вход с кодом из письма
  tg?: string;
  vk?: string;
  via: LoginVia;
  created: number;
  subUntil?: number; // до какого момента оплачена подписка
  hue: number; // цвет кружка-аватара, пока нет фото
  avatar?: string; // /media/img/… — фото профиля
  noComments?: boolean; // администратор запретил комментарии
  ban?: { until: number; reason?: string }; // бан на время: комментарии и лайки закрыты
};

// бан ещё действует (проверяем и время — кабинет может быть открыт дольше срока бана)
export const banActive = (a: Account | null | undefined) => !!a?.ban && a.ban.until > Date.now();

export type PayMethod = "card" | "yoomoney" | "tg" | "crypto";
export type Payment = {
  id: string;
  months: number;
  amount: number;
  cur?: "RUB" | "USD"; // нет — рубли (старые заявки)
  method: PayMethod;
  sender: string; // как подписан перевод: имя / последние цифры карты / ник
  note?: string;
  email?: string; // почта плательщика — только в админке
  receiptPdf?: boolean; // чек — файл PDF, а не снимок
  receipt?: string; // снимок чека (сжатый) — отправляется на сервер
  hasReceipt?: boolean;
  created: number;
  status: "pending" | "ok" | "rejected";
  reason?: string; // почему отклонено
  decided?: number;
};

export type Notify = {
  newBooks: boolean;
  followed: boolean;
  subEnd: boolean;
  news: boolean;
  shop?: boolean; // следить за обновлениями магазина
  thanks?: boolean; // следить за новыми благодарностями
};

/** 18+: yes — возраст подтверждён; hide — не показывать 18+ вообще; unknown — ещё не спрашивали */
export type AdultPref = "yes" | "hide" | "unknown";

type Ctx = {
  ready: boolean;
  role: Role;
  staff: boolean; // открыта админка — всё творчество доступно для проверки
  account: Account | null;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  blocked: boolean;
  adult: AdultPref;
  setAdult: (v: AdultPref) => void;
  follows: string[];
  toggleFollow: (slug: string) => void;
  likes: string[];
  setLiked: (slug: string, on: boolean) => void;
  notify: Notify;
  setNotify: (n: Notify) => void;
  payments: Payment[];
};

const defaultNotify: Notify = {
  newBooks: true,
  followed: true,
  subEnd: true,
  news: false,
};

const AccountCtx = createContext<Ctx>({
  ready: false,
  role: "guest",
  staff: false,
  account: null,
  refresh: async () => {},
  logout: async () => {},
  blocked: false,
  adult: "unknown",
  setAdult: () => {},
  follows: [],
  toggleFollow: () => {},
  likes: [],
  setLiked: () => {},
  notify: defaultNotify,
  setNotify: () => {},
  payments: [],
});

export const useAccount = () => useContext(AccountCtx);
// роль для доступа к произведениям: вошедший в админку видит и слушает всё (проверка опубликованного)
export const useRole = () => {
  const { role, staff } = useContext(AccountCtx);
  return { role: staff ? ("subscriber" as Role) : role };
};

// почта подтверждена — до этого аккаунт считается гостем (решение автора 26.12.2026)
export const verified = (a: Account | null | undefined): a is Account => !!a && a.emailConfirmed !== false;

export function roleOf(a: Account | null): Role {
  if (!a) return "guest";
  if (a.subUntil && a.subUntil > Date.now()) return "subscriber";
  return verified(a) ? "user" : "pending";
}

type Me = {
  account: Account;
  notify: Notify;
  follows: string[];
  likes: string[];
  payments: Payment[];
} | null;

export default function RoleProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [ready, setReady] = useState(false);
  const [staff, setStaff] = useState(false);
  const [me, setMe] = useState<Me>(null);
  const [adult, setAdultState] = useState<AdultPref>("unknown");

  const refresh = useCallback(async () => {
    const r = await api<Me>("me/");
    if (r.ok) {
      const m = r.data && (r.data as Me)?.account ? (r.data as Me) : null;
      // места, где остановился на других устройствах, — до показа страницы (но ждём не дольше полутора секунд)
      await Promise.race([setPlacesUser(m?.account.id ?? null), new Promise((ok) => setTimeout(ok, 1500))]);
      setMe(m);
    }
    window.dispatchEvent(new Event("pg-stats")); // счётчики в шапке — пересчитать
  }, []);

  useEffect(() => {
    (async () => {
      // данные из админки с сервера (вошедший администратор получает полные, с черновиками) и свой аккаунт
      let isAdmin = false;
      try {
        isAdmin = !!localStorage.getItem("pg-admin");
        const ad = localStorage.getItem("pg-adult");
        if (ad === "yes" || ad === "hide") setAdultState(ad);
        // данные старого прототипа из браузера больше не нужны
        for (const k of [
          "pg-account",
          "pg-payments",
          "pg-follow",
          "pg-notify",
          "pg-likes",
          "pg-admin-data",
          "pg-demo-role",
          "pg-demo-mod",
        ])
          localStorage.removeItem(k);
      } catch {}
      await Promise.all([
        (async () => {
          if (isAdmin && (await loadContent(true))) setStaff(true);
          else await loadContent(false);
        })(),
        refresh(),
      ]);
      markHydrated();
      setReady(true);
    })();
  }, [refresh]);

  // Обложки и баннеры показываем, только когда пришли актуальные данные из админки:
  // иначе на миг мелькают встроенные (старые) обложки, пока грузятся новые. См. .pg-ready в globals.css
  useEffect(() => {
    if (!ready) return;
    requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add("pg-ready")));
  }, [ready]);

  // Правки из админки доходят и до уже открытых вкладок: раз в минуту и при возврате на вкладку
  // сайт спрашивает номер ревизии и перезагружает данные, только если что-то поменялось.
  // В самой админке не перезагружаем — там могут быть несохранённые правки.
  useEffect(() => {
    if (!ready) return;
    let rev: number | null = null; // null — ещё не спрашивали
    let busy = false;
    const check = async () => {
      if (busy || document.hidden || location.pathname.startsWith("/admin")) return;
      busy = true;
      try {
        const r = await fetch("/api/content/rev/", { cache: "no-store" });
        const j = r.ok ? await r.json() : null;
        if (typeof j?.rev !== "number") return;
        const n: number = j.rev;
        if (rev !== null && n !== rev) {
          if (!(staff && (await loadContent(true)))) await loadContent(false);
        }
        rev = n;
      } catch {
      } finally {
        busy = false;
      }
    };
    check();
    const t = setInterval(check, 60_000);
    const onVis = () => !document.hidden && check();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [ready, staff]);

  // место в книге и в аудио: отправляем понемногу, при возврате на вкладку забираем новое с других устройств
  useEffect(() => {
    if (!ready) return;
    const t = setInterval(() => void flushPlaces(), 30_000);
    const vis = () => (document.hidden ? void flushPlaces(true) : void pullPlaces());
    const bye = () => void flushPlaces(true);
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("pagehide", bye);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("pagehide", bye);
    };
  }, [ready]);

  const logout = useCallback(async () => {
    await flushPlaces();
    await api("auth/logout/", "POST", {});
    void setPlacesUser(null);
    setMe(null);
  }, []);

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

  const toggleFollow = useCallback(
    (slug: string) => {
      if (!me) return;
      const on = !me.follows.includes(slug);
      setMe({
        ...me,
        follows: on
          ? [...me.follows, slug]
          : me.follows.filter((s) => s !== slug),
      });
      api("me/follow/", "POST", { slug, on }).then((r) => {
        if (!r.ok) void refresh();
      });
    },
    [me, refresh],
  );

  const setLiked = useCallback(
    (slug: string, on: boolean) => {
      if (!me) return;
      setMe({
        ...me,
        likes: on
          ? [...me.likes.filter((s) => s !== slug), slug]
          : me.likes.filter((s) => s !== slug),
      });
    },
    [me],
  );

  const setNotify = useCallback(
    (n: Notify) => {
      if (!me) return;
      setMe({ ...me, notify: n });
      api("me/", "PATCH", { notify: n }).then((r) => {
        if (!r.ok) void refresh();
      });
    },
    [me, refresh],
  );

  const account = me?.account || null;
  // свои лайки — в общий счётчик лайков
  useEffect(() => {
    if (ready) setMyLikes(me?.likes || []);
  }, [me, ready]);
  return (
    <AccountCtx.Provider
      value={{
        ready,
        role: roleOf(account),
        staff,
        blocked: false,
        account,
        refresh,
        logout,
        adult,
        setAdult,
        follows: me?.follows || [],
        toggleFollow,
        likes: me?.likes || [],
        setLiked,
        notify: me?.notify || defaultNotify,
        setNotify,
        payments: me?.payments || [],
      }}
    >
      {children}
    </AccountCtx.Provider>
  );
}
