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
  me?: boolean; // аккаунт из этого браузера
};

export type APay = Payment & {
  userId: string;
  userName: string;
  code: string;
  me?: boolean;
  decidedBy?: string;
};

export type AdminSettings = {
  tgPavel: string;
  tgWife: string;
  emailComments: string;
  card: string;
  yoomoney: string;
  donateBot: string;
  rubMonth: string; // сколько рублей переводить картой Мир / ЮMoney за месяц
  rubYear: string; // … и за год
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

export const ADMINS = { pavel: "Павел", wife: "Супруга" } as const;
export type AdminId = keyof typeof ADMINS;

const KEY = "pg-admin-data";
const DAY = 86400000;

function demo(): AdminData {
  const now = Date.now();
  const names = [
    ["Андрей К.", "andrey.k@example.com", "", ""],
    ["Марина", "", "@marina_reads", ""],
    ["Олег", "oleg@example.com", "", "vk.com/oleg"],
    ["Читатель_42", "", "", "vk.com/reader42"],
    ["Светлана Н.", "sveta@example.com", "", ""],
    ["Игорь", "", "@igor_audio", ""],
    ["Дмитрий В.", "dima@example.com", "@dimav", ""],
    ["Елена, карта *5532", "lena@example.com", "", ""],
    ["Артём", "", "", "vk.com/artem"],
    ["Ксения", "", "@ksu", ""],
    ["Павел Т.", "pavel.t@example.com", "", ""],
    ["Наталья", "nat@example.com", "", ""],
  ];
  const users: AUser[] = names.map(([name, email, tg, vk], i) => ({
    id: `d${i + 1}`,
    name,
    email: email || undefined,
    tg: tg || undefined,
    vk: vk || undefined,
    created: now - (i * 3 + 1) * DAY,
    subUntil: [0, 2, 4, 6].includes(i)
      ? now + (20 - i * 4) * DAY
      : i === 8
        ? now - 5 * DAY
        : undefined,
    hue: (i * 47) % 360,
  }));
  const pay = (
    i: number,
    u: number,
    months: number,
    method: PayMethod,
    sender: string,
    ago: number,
    status: APay["status"],
    reason?: string,
  ): APay => ({
    id: `p${i}`,
    userId: users[u].id,
    userName: users[u].name,
    code: `PG-${2000 + u * 37}`,
    months,
    amount: months * 300,
    method,
    sender,
    created: now - ago,
    status,
    reason,
    decided: status === "pending" ? undefined : now - ago + 3600000,
    decidedBy: status === "pending" ? undefined : "Супруга",
  });
  return {
    users,
    payments: [
      pay(1, 4, 1, "card", "Светлана Н., карта *4417", 40 * 60000, "pending"),
      pay(
        2,
        5,
        3,
        "yoomoney",
        "Игорь, кошелёк 4100 1173 2290 0175",
        3 * 3600000,
        "pending",
      ),
      pay(3, 9, 1, "tg", "@ksu", 20 * 3600000, "pending"),
      pay(4, 0, 1, "card", "Андрей К., карта *0981", 2 * DAY, "ok"),
      pay(
        5,
        7,
        1,
        "card",
        "Елена, карта *5532",
        4 * DAY,
        "rejected",
        "Перевод не найден. Проверьте сумму и реквизиты.",
      ),
    ],
    bans: [],
    blocked: [],
    log: [],
    settings: {
      tgPavel: "",
      tgWife: "",
      emailComments: "",
      card: "",
      yoomoney: "",
      donateBot: "",
      rubMonth: "",
      rubYear: "",
    },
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
  "rubMonth",
  "rubYear",
] as const;
export function savePublicSettings(s: AdminSettings) {
  return storePut(
    "settings",
    Object.fromEntries(PUBLIC_SETTINGS.map((k) => [k, s[k] || ""])),
  );
}
