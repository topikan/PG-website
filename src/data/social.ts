// Ресурсы автора — из открытых источников (описание его Boosty и YouTube). Проверить с автором перед запуском.
export type Social = { id: string; name: string; handle: string; href: string; text: string };

export const socials: Social[] = [
  { id: "youtube", name: "YouTube", handle: "@pal_gorodensky", href: "https://youtube.com/@pal_gorodensky", text: "Аудиофильмы в открытом доступе" },
  { id: "vk", name: "ВКонтакте", handle: "vk.com/pal_gorodensky", href: "https://vk.com/pal_gorodensky", text: "Аудиофильмы и новости" },
  { id: "boosty", name: "Boosty", handle: "pal_gorodenskij", href: "https://boosty.to/pal_gorodenskij", text: "Ранний доступ и закулисье" },
  { id: "telegram", name: "Telegram", handle: "@gorodenskij_bot", href: "https://t.me/gorodenskij_bot", text: "Закрытая группа для слушателей" },
];

// Поддержать автора — донат-бот в Telegram
export const donate = { href: "https://t.me/PG_donate_bot", handle: "@PG_donate_bot" };

/*
  Личные контакты автора (прислал 16.12.2026). Основной — почта на домене сайта:
  адрес впишем, когда заведём ящик (пока пусто — блок почты не показывается).
*/
export const contactEmail = "mail@gorodensky.net";
export const personal = [
  { id: "telegram", name: "Telegram", handle: "@PGcreatorworlds", href: "https://t.me/PGcreatorworlds" },
  { id: "vk", name: "ВКонтакте", handle: "vk.ru/pal_gorodenskij", href: "https://vk.ru/pal_gorodenskij" },
];

/*
  Разовые донаты, сумма — любая.
  Мир: ЮMoney и карта Альфа-Банка — настоящие реквизиты только на домене автора (в админке),
  на тестовом адресе их не публикуем. Без Мир: донат-бот в Telegram и Boosty.
*/
export const donateWorld = [
  { id: "tg", name: "Telegram", text: "Донат через бота автора", href: "https://t.me/PG_donate_bot" },
  {
    id: "boosty",
    name: "Boosty",
    text: "Разовый донат на Boosty",
    href: "https://boosty.to/pal_gorodenskij/single-payment/donation/403086/target?share=target_link",
  },
];
