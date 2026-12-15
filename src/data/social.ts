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
