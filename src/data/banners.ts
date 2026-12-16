// Рекламные баннеры на главной. Включаются и выключаются в админке. hidden — выключен по умолчанию.
// avatar — круглая картинка слева (одного размера у всех баннеров); text — строки через \n.
export type Banner = { id: string; title: string; kicker?: string; text: string; cta: string; href: string; avatar?: string; hidden?: boolean };

export const banners: Banner[] = [
  {
    id: "channel2",
    kicker: "Второй канал автора",
    title: "Моя Автономия",
    text: "Авторский проект, посвященный подготовке к ЧС различных масштабов.\nМного полезных видео, обзоров, практических советов.",
    cta: "Смотреть",
    href: "https://www.youtube.com/@My_Autonomy",
    avatar: "/brand/ad-avtonomiya.webp",
  },
  {
    id: "shop",
    title: "Официальный магазин автора",
    text: "Книги, комиксы, коллекционные и подарочные издания, различный мерч, сувениры",
    cta: "В магазин",
    href: "/shop/",
    avatar: "/brand/ad-shop.webp",
    hidden: false,
  },
];

// Старые тексты встроенных баннеров: если автор их не менял — подменяем на новые
export const oldAdTexts: Record<string, string[]> = {
  channel2: ["Лекции, обзоры и закулисье создания аудиофильмов."],
  shop: ["Книги с автографом, значки и магнитики — по предзаказу."],
};
