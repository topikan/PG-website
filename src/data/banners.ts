// Рекламные баннеры на главной. Включаются и выключаются в админке. hidden — выключен по умолчанию.
export type Banner = { id: string; title: string; text: string; cta: string; href: string; hidden?: boolean };

export const banners: Banner[] = [
  {
    id: "channel2",
    title: "Второй канал автора",
    text: "Лекции, обзоры и закулисье создания аудиофильмов.",
    cta: "Смотреть",
    href: "https://youtube.com/@pal_gorodensky",
  },
  {
    id: "shop",
    title: "Бумажные книги автора",
    text: "Романы и сборники в бумаге — под заказ.",
    cta: "В магазин",
    href: "/shop/",
    hidden: false,
  },
];
