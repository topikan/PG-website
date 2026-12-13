// Тестовые данные для прототипа. Потом их заменит база данных и админка.

export type Format = "audio" | "text" | "video";
export type Access = "free" | "sub";

export interface Work {
  slug: string;
  title: string;
  part?: string; // «Часть первая», «Том 1»
  series?: string;
  short: string; // одна строка под обложкой
  formats: Format[];
  access: Access;
  duration?: string; // «12 ч 47 мин»
  adult?: boolean; // 18+
  cover?: string; // путь к обложке 1200×1800, когда автор пришлёт
  tint: string; // цвет заглушки обложки
}

export const works: Work[] = [
  {
    slug: "poslednie-vremena-1",
    title: "Последние времена",
    part: "Часть первая",
    series: "Последние времена",
    short: "Реалистичный постапокалиптический боевик.",
    formats: ["audio"],
    access: "sub",
    duration: "16 ч 56 мин",
    adult: true,
    tint: "#5a1212",
  },
  {
    slug: "poslednie-vremena-2",
    title: "Последние времена",
    part: "Часть вторая",
    series: "Последние времена",
    short: "Продолжение истории о выживших.",
    formats: ["audio"],
    access: "sub",
    duration: "2 ч 44 мин",
    adult: true,
    tint: "#3d1010",
  },
  {
    slug: "dezaktivatsiya",
    title: "Дезактивация",
    short: "Опасная зона. Борьба за выживание.",
    formats: ["text"],
    access: "free",
    tint: "#2a2f2a",
  },
  {
    slug: "gorod",
    title: "Город",
    short: "История о том, как всё начиналось.",
    formats: ["audio"],
    access: "free",
    duration: "1 ч 20 мин",
    tint: "#2b2b30",
  },
  {
    slug: "lyudi-nelyudi-1",
    title: "Люди-нелюди",
    part: "Том 1",
    series: "Люди-нелюди",
    short: "Сборник постапокалиптических рассказов.",
    formats: ["audio"],
    access: "sub",
    duration: "9 ч 14 мин",
    tint: "#1f2430",
  },
  {
    slug: "lyudi-nelyudi-2",
    title: "Люди-нелюди",
    part: "Том 2",
    series: "Люди-нелюди",
    short: "Новые истории из мира после катастрофы.",
    formats: ["audio", "video"],
    access: "free",
    duration: "8 ч 32 мин",
    tint: "#26202a",
  },
  {
    slug: "igry-bogov",
    title: "Игры богов",
    short: "Фэнтези в мире древних богов.",
    formats: ["audio", "text"],
    access: "sub",
    duration: "3 ч 05 мин",
    tint: "#3a2a14",
  },
  {
    slug: "ya-svoboden",
    title: "Я свободен",
    short: "Анимационный сериал. 5 серий.",
    formats: ["video"],
    access: "free",
    duration: "5 серий",
    tint: "#1a2a2a",
  },
];

export const slides = [
  {
    kicker: "Новая книга",
    title: "Дезактивация",
    text: "Опасная зона. Борьба за выживание.",
    slug: "dezaktivatsiya",
    access: "free" as Access,
  },
  {
    kicker: "Новая глава",
    title: "Последние времена II",
    text: "Глава 2. Серый человек",
    slug: "poslednie-vremena-2",
    access: "sub" as Access,
  },
  {
    kicker: "Сериал",
    title: "Я свободен",
    text: "Анимационный сериал. Первые серии бесплатно.",
    slug: "ya-svoboden",
    access: "free" as Access,
  },
];

// Счётчики под логотипом (потом будут считаться на сервере)
export const stats = { registered: 12480, subscribers: 1230 };

export const formatLabel: Record<Format, string> = {
  audio: "Аудио",
  text: "Текст",
  video: "Видео",
};
