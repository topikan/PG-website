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
  cover?: string; // обложка: /covers/<имя>, на сайте лежат версии -600.webp и -1200.webp
  authors?: string; // соавторы, если есть
  bannerPos?: string; // какую часть обложки показывать в баннере (CSS object-position)
  tint: string; // цвет заглушки обложки
}

export const works: Work[] = [
  // Описания, форматы и доступ — пока тестовые, заменим на настоящие от автора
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
    slug: "lyudi-nelyudi-1",
    title: "Люди-нелюди",
    part: "Том 1",
    series: "Люди-нелюди",
    short: "Сборник постапокалиптических рассказов.",
    formats: ["audio"],
    access: "sub",
    cover: "/covers/lyudi-nelyudi-1",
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
    cover: "/covers/lyudi-nelyudi-2",
    tint: "#26202a",
  },
  {
    slug: "lyudi-nelyudi-3",
    title: "Люди-нелюди",
    part: "Том 3",
    series: "Люди-нелюди",
    short: "Описание появится позже.",
    formats: ["audio"],
    access: "sub",
    cover: "/covers/lyudi-nelyudi-3",
    tint: "#26202a",
  },
  {
    slug: "dezaktivatsiya",
    title: "Дезактивация",
    authors: "Паль Городенский, Валентин Шешиков",
    short: "Опасная зона. Борьба за выживание.",
    formats: ["text"],
    access: "free",
    cover: "/covers/dezaktivatsiya",
    tint: "#2a2f2a",
  },
  {
    slug: "gorod",
    title: "Город",
    short: "История о том, как всё начиналось.",
    formats: ["audio"],
    access: "free",
    cover: "/covers/gorod",
    tint: "#2b2b30",
  },
  {
    slug: "igry-bogov",
    title: "Игры богов",
    short: "Фэнтези в мире древних богов.",
    formats: ["audio", "text"],
    access: "sub",
    cover: "/covers/igry-bogov",
    tint: "#3a2a14",
  },
  {
    slug: "istorii-so-vkusom",
    title: "Истории со вкусом",
    short: "Сатирические рассказы.",
    formats: ["audio"],
    access: "free",
    cover: "/covers/istorii-so-vkusom",
    tint: "#3a2414",
  },
  {
    slug: "nad-urovnem-morya",
    title: "Над уровнем моря",
    short: "Описание появится позже.",
    formats: ["audio"],
    access: "sub",
    cover: "/covers/nad-urovnem-morya",
    bannerPos: "50% 38%",
    tint: "#123a34",
  },
  {
    slug: "posleslovie",
    title: "Послесловие",
    short: "Описание появится позже.",
    formats: ["audio"],
    access: "sub",
    cover: "/covers/posleslovie",
    tint: "#14203a",
  },
  {
    slug: "drugie-miry",
    title: "Другие миры",
    short: "Описание появится позже.",
    formats: ["audio"],
    access: "sub",
    tint: "#24143a",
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
    kicker: "Новая книга",
    title: "Над уровнем моря",
    text: "",
    slug: "nad-urovnem-morya",
    access: "sub" as Access,
  },
];

// Счётчики под логотипом (потом будут считаться на сервере)
export const stats = { registered: 12480, subscribers: 1230 };

export const formatLabel: Record<Format, string> = {
  audio: "Аудио",
  text: "Текст",
  video: "Видео",
};
