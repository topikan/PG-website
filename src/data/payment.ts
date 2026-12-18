import type { PayMethod } from "@/components/RoleProvider";

/*
  Способы оплаты подписки. Всё переводом напрямую автору, подтверждение — вручную в админке.
  ВНИМАНИЕ: в прототипе реквизиты ненастоящие. Настоящие появятся только на домене автора,
  их не публикуем на тестовом адресе.
*/
/*
  Цена — в долларах, чтобы было понятно во всём мире (решение автора, 16.12.2026):
  3$ в месяц, 30$ в год. Картой Мир и через ЮMoney платят рублями — сумму в рублях автор задаёт в админке.
*/
export const PRICE_USD = 3;
export const plans = [
  { months: 1, label: "На месяц", usd: 3 },
  { months: 12, label: "На год", usd: 30 },
];
export const periods = plans; // старое имя
// рубли по умолчанию, пока автор не вписал свои в админке
export const RUB_DEFAULT: Record<number, number> = { 1: 300, 12: 3000 };
export const PRICE = RUB_DEFAULT[1];
export const usd = (n: number) => `${n}$`;
export const PRICE_TEXT = `${usd(PRICE_USD)} в месяц`;

export type Method = {
  id: PayMethod;
  title: string;
  short: string;
  where: string;
  requisite?: { label: string; value: string };
  soon?: boolean;
  group: "mir" | "other";
};

// по документу автора (18.12.2026): Мир и Белкарт — ЮMoney и карта Альфа-Банка; все остальные — Tribute
export const methods: Method[] = [
  {
    id: "yoomoney",
    title: "ЮMoney",
    short: "Перевод на кошелёк",
    where: "Мир, Белкарт",
    requisite: { label: "Номер кошелька ЮMoney", value: "" },
    group: "mir",
  },
  {
    id: "card",
    title: "Карта Альфа-Банка",
    short: "Перевод на карту",
    where: "Мир, Белкарт",
    requisite: { label: "Номер карты Альфа-Банка", value: "" },
    group: "mir",
  },
  {
    id: "tg",
    title: "Tribute",
    short: "Любая валюта и крипта",
    where: "Любая страна, любая валюта, криптовалюта",
    group: "other",
  },
];

export const months = (n: number) => (n === 1 ? "месяц" : n < 5 ? "месяца" : "месяцев");
export const rub = (n: number) => `${n.toLocaleString("ru-RU")} ₽`;
// сумма платежа в своей валюте: рубли (карта, ЮMoney) или доллары (Telegram, крипта)
export const money = (n: number, cur?: "RUB" | "USD") => (cur === "USD" ? usd(n) : rub(n));
export const isUsd = (m: PayMethod) => m === "tg" || m === "crypto";

// «Подписка навсегда» (выдаёт администратор, например автору сайта): дата окончания — 1 января 2100
export const LIFETIME = Date.UTC(2100, 0, 1);
export const isLifetime = (until?: number | null) => !!until && until >= LIFETIME;
