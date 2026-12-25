import { storeGet, storePut } from "./store";
import type { Payment, PayMethod } from "@/components/RoleProvider";

/*
  Данные админки в прототипе: вымышленные пользователи и оплаты, чтобы было видно, как это работает.
  Плюс настоящий аккаунт из этого браузера (если вошли) — его оплаты админка подтверждает по-настоящему.
  На сервере всё это будет из базы.
*/
export type AUser = {
  id: string;
  name: string;
  email?: string;
  tg?: string;
  vk?: string;
  created: number;
  subUntil?: number;
  hue: number;
  me?: boolean;
  confirmed?: boolean; // почта подтверждена
  blocked?: boolean;
  noComments?: boolean;
  avatar?: string;
  banUntil?: number; // бан на время — до
  banReason?: string;
};

// удалённые навсегда: почта закрыта для регистрации (хранится только хеш)
export type AGone = { hash: string; name: string; created: number; reason?: string; by?: string };

export type APay = Payment & {
  userId: string;
  userName: string;
  code: string;
  me?: boolean;
  decidedBy?: string;
};

export type AdminSettings = {
  tgAuthor: string;
  tgWife: string;
  emailComments: string;
  card: string;
  yoomoney: string;
  donateBot: string;
  tributeSub: string; // ссылка Tribute для оплаты подписки на месяц
  tributeSubYear: string; // … и на год
  yoomoneyLink: string;
  remindDays: string; // за сколько дней до конца подписки напоминать (мигает кнопка и т. д.), по умолчанию 5 // страница ЮMoney для перевода на кошелёк картой любого банка
  tributeDonate: string; // ссылка Tribute для разовых донатов
  rubMonth: string; // сколько рублей переводить картой Мир / ЮMoney за месяц
  rubYear: string; // … и за год
  usdMonth: string; // цена подписки в долларах за месяц (пусто — 3)
  usdYear: string; // … и за год (пусто — 30)
};

// Полная блокировка: аккаунт не может войти и видит сайт как гость
export type Blocked = { id: string; name: string; email?: string; t: number };

export type AdminData = {
  users: AUser[];
  payments: APay[];
  bans: string[]; // запрет только на комментарии
  blocked: Blocked[];
  log: { t: number; who: string; text: string }[];
  settings: AdminSettings;
};

export const ADMINS = { author: "Автор", wife: "Алиса" } as const;
export type AdminId = keyof typeof ADMINS;

const KEY = "pg-admin-data";
const DAY = 86400000;

// пустые данные: пользователи и оплаты появятся вместе с настоящими аккаунтами на сервере
function demo(): AdminData {
  return {
    users: [],
    payments: [],
    bans: [],
    blocked: [],
    log: [],
    settings: { tgAuthor: "", tgWife: "", emailComments: "", card: "", yoomoney: "", donateBot: "", tributeSub: "", tributeSubYear: "", tributeDonate: "", yoomoneyLink: "", remindDays: "", rubMonth: "", rubYear: "", usdMonth: "", usdYear: "" },
  };
}

export function loadAdmin(): AdminData {
  const pub = adminRequisites();
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    if (v && Array.isArray(v.users) && Array.isArray(v.payments)) {
      const d = demo();
      return {
        ...d,
        ...v,
        settings: { ...d.settings, ...(v.settings || {}), ...pub },
        bans: Array.isArray(v.bans) ? v.bans : [],
        blocked: Array.isArray(v.blocked) ? v.blocked : [],
        log: Array.isArray(v.log) ? v.log : [],
      };
    }
  } catch {}
  const d0 = demo();
  return { ...d0, settings: { ...d0.settings, ...pub } };
}

export function saveAdmin(d: AdminData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {}
  window.dispatchEvent(new Event("pg-admin-data"));
}

// Заблокирован ли аккаунт (по номеру аккаунта или почте) — для входа и для роли на сайте
export function isBlocked(
  a: { created: number; email?: string } | null,
): boolean {
  if (!a || typeof window === "undefined") return false;
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || "null");
    const list: Blocked[] = Array.isArray(d?.blocked) ? d.blocked : [];
    const email = a.email?.trim().toLowerCase();
    return list.some(
      (b) =>
        b &&
        (b.id === `u${a.created}` ||
          (!!email && b.email?.toLowerCase() === email)),
    );
  } catch {
    return false;
  }
}

// Реквизиты и цены в рублях, которые автор ввёл в админке (хранятся на сервере, видны всем)
export function adminRequisites(): Partial<AdminSettings> {
  if (typeof window === "undefined") return {};
  return storeGet<Partial<AdminSettings>>("settings") || {};
}

export const PUBLIC_SETTINGS = [
  "card",
  "yoomoney",
  "donateBot",
  "tributeSub",
  "tributeSubYear",
  "tributeDonate",
  "yoomoneyLink",
  "remindDays",
  "rubMonth",
  "rubYear",
  "usdMonth",
  "usdYear",
] as const;
export function savePublicSettings(s: AdminSettings) {
  return storePut(
    "settings",
    Object.fromEntries(PUBLIC_SETTINGS.map((k) => [k, s[k] || ""])),
  );
}
