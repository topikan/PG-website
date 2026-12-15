import { site } from "./site";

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
    id: "dev",
    title: "Нужен сайт?",
    text: `Этот сайт сделал ${site.devName}. Сайты под ключ для авторов, блогеров и бизнеса.`,
    cta: "Узнать больше",
    href: site.devUrl,
    hidden: true, // выключен: сайт не перегружаем, ссылка на разработчика есть в подвале
  },
  {
    id: "shop",
    title: "Бумажные книги автора",
    text: "Романы и сборники в бумаге — под заказ.",
    cta: "В магазин",
    href: "/shop/",
    hidden: true,
  },
];
