import type { PayMethod } from "@/components/RoleProvider";

/*
  Способы оплаты подписки. Всё переводом напрямую автору, подтверждение — вручную в админке.
  ВНИМАНИЕ: в прототипе реквизиты ненастоящие. Настоящие появятся только на домене автора,
  их не публикуем на тестовом адресе.
*/
export const PRICE = 300;

export const periods = [
  { months: 1, label: "1 месяц" },
  { months: 3, label: "3 месяца" },
  { months: 6, label: "6 месяцев" },
  { months: 12, label: "12 месяцев" },
];

export type Method = {
  id: PayMethod;
  title: string;
  short: string;
  where: string;
  requisite?: { label: string; value: string };
  soon?: boolean;
};

export const methods: Method[] = [
  {
    id: "card",
    title: "Карта Мир",
    short: "Перевод на карту",
    where: "Россия, Беларусь и другие страны, где работает Мир",
    requisite: { label: "Номер карты (Альфа-Банк)", value: "2200 0000 0000 0000" },
  },
  {
    id: "yoomoney",
    title: "ЮMoney",
    short: "Перевод на кошелёк",
    where: "С кошелька ЮMoney или карты Мир",
    requisite: { label: "Номер кошелька", value: "4100 0000 0000 000" },
  },
  {
    id: "tg",
    title: "Telegram",
    short: "Донат-бот автора",
    where: "Для других стран — где нет карт Мир",
  },
  {
    id: "crypto",
    title: "Криптовалюта",
    short: "Скоро",
    where: "Появится после запуска сайта",
    soon: true,
  },
];

export const months = (n: number) => (n === 1 ? "месяц" : n < 5 ? "месяца" : "месяцев");
export const rub = (n: number) => `${n.toLocaleString("ru-RU")} ₽`;
