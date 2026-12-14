// Данные произведений. Потом их заменит база данных и админка.
import type { Level } from "@/lib/access";

export type Format = "audio" | "text" | "video";
export type Access = "free" | "sub";

// Глава большой книги, рассказ (эпизод) сборника или серия сериала
export interface Chapter {
  slug: string; // glava-1, epilog, seriya-1
  label: string; // «Глава 1», «Эпизод II», «Эпилог», «Серия 1»
  title: string;
  annotation: string;
  duration?: string; // «1:35:31»
  formats: Format[];
  access: Access;
  adult?: boolean;
  cover?: string; // своя обложка главы; если нет — берётся обложка книги
  open?: Partial<Record<Format, Level>>; // кому открыта каждая версия (см. lib/access.ts)
}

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
  annotation?: string; // аннотация на странице книги
  about?: string[]; // текст вверху страницы: абзацы, ссылки как [слова](/адрес/)
  notice?: string; // отдельная пометка под текстом («Внимание! …»)
  paper?: boolean; // есть бумажная версия в магазине (/shop/<slug>/)
  unit?: string; // как называются части: «глава», «рассказ», «серия», «эпизод»
  chapters?: Chapter[];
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
    // Заполнено по документу автора
    slug: "lyudi-nelyudi-1",
    title: "Люди-Нелюди",
    part: "Том первый",
    series: "Люди-Нелюди",
    short: "Сборник постапокалиптических рассказов",
    formats: ["text", "audio"],
    access: "free",
    cover: "/covers/lyudi-nelyudi-1",
    tint: "#1f2430",
    unit: "эпизод",
    paper: true,
    about: [
      "Первый том сборника постапокалиптических и эмоциональных рассказов с неожиданными концовками. Главные герои и сюжеты эпизодов данного собрания никак не связаны между собой. Это абсолютно разные произведения, с непохожими друг на друга героями и ситуациями, в которых они оказываются. Однако все рассказы сборника одинаково показывают реальную жизнь людей в условиях полностью изменившегося мира. Каждое произведение посвящено отдельному сценарию заката человечества, последним временам современной цивилизации и всем очевидным перспективам нашего с вами возможного будущего.",
      "В первый том собрания входит девять рассказов, таких тематических жанров, как постапокалипсис, антиутопия, социальная фантастика, мистика. Восемь из них озвучены автором в стиле [аудиофильма](/faq/#audiofilm), а с девятым эпизодом можно ознакомиться исключительно [в бумажной версии сборника](/shop/lyudi-nelyudi-1/). Это не совсем рассказ, а скорее авторский ход с очень глубоким смыслом, который понимает каждый по-своему.",
    ],
    notice: "Внимание! Первый рассказ данного сборника озвучен без опыта и хорошего оборудования. Остальные эпизоды собрания сделаны качественно.",
  },
  {
    slug: "lyudi-nelyudi-2",
    title: "Люди-Нелюди",
    part: "Том второй",
    series: "Люди-Нелюди",
    short: "Новые истории из мира после катастрофы.",
    formats: ["audio", "video"],
    access: "free",
    cover: "/covers/lyudi-nelyudi-2",
    tint: "#26202a",
  },
  {
    slug: "lyudi-nelyudi-3",
    title: "Люди-Нелюди",
    part: "Том третий",
    series: "Люди-Нелюди",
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

// ---- Главы (тестовые аннотации; названия и длительности глав — с YouTube-канала автора) ----

const ANNOT = "Аннотация главы появится позже. Здесь будет короткое описание без спойлеров.";

function ch(
  n: number | string,
  title: string,
  duration: string,
  access: Access,
  opts: Partial<Chapter> = {},
): Chapter {
  const isNum = typeof n === "number";
  return {
    slug: isNum ? `glava-${n}` : String(n),
    label: isNum ? `Глава ${n}` : "Эпилог",
    title,
    annotation: ANNOT,
    duration,
    formats: ["audio"],
    access,
    ...opts,
  };
}

const chaptersBySlug: Record<string, Chapter[]> = {
  // Доступ глав берётся от книги; ознакомительная часть считается по правилам автора (см. lib/access.ts)
  "poslednie-vremena-1": [
    ch(1, "Не друг, не враг, не трус", "1:35:31", "free"),
    ch(2, "Затишье перед бурей", "1:14:46", "free"),
    ch(3, "Свои среди чужих", "1:17:22", "sub"),
    ch(4, "Чужие среди своих", "1:19:07", "sub"),
    ch(5, "Любой ценой", "1:20:30", "sub"),
    ch(6, "Беда не приходит одна", "1:21:15", "sub"),
    ch(7, "Слишком много крови", "1:30:40", "sub"),
    ch(8, "Никто не умрёт", "1:37:03", "sub"),
    ch(9, "Пока гибнет мир", "1:11:12", "sub"),
    ch(10, "Мой дом — моя крепость", "1:20:49", "sub"),
    ch(11, "За всё приходится платить", "1:21:42", "sub"),
    ch(12, "Это только начало", "1:26:54", "sub"),
    ch("epilog", "Эпилог", "20:13", "sub"),
  ],
  // Люди-Нелюди, том первый — названия и доступ точно по документу автора
  "lyudi-nelyudi-1": (
    [
      ["I", "Кто тогда остается?", "guest", "user"],
      ["II", "Это не твоя война", "guest", "sub"],
      ["III", "Не наш", "user", "sub"],
      ["IV", "Промысел", "user", "sub"],
      ["V", "Голос из темноты", "user", "sub"],
      ["VI", "Идеальный гражданин", "user", "sub"],
      ["VII", "Все закончится в полдень", "user", "sub"],
      ["VIII", "Мы все хотели жить в раю", "user", "sub"],
      ["IX", "Побежденный", "paper", "paper"],
    ] as [string, string, Level, Level][]
  ).map(([n, title, audio, text], i) => ({
    slug: `epizod-${i + 1}`,
    label: `Эпизод ${n}`,
    title,
    annotation: "",
    formats: ["text", "audio"] as Format[],
    access: "free" as Access,
    open: { audio, text },
  })),
  "poslednie-vremena-2": [
    ch(1, "Не друг, не враг, не брат", "1:21:52", "free"),
    ch(2, "Серый человек", "1:20:00", "free"),
  ],
  "lyudi-nelyudi-3": [
    { ...ch(1, "Эпизод I", "1:20:00", "free"), slug: "epizod-1", label: "Эпизод I", title: "Название появится позже" },
    { ...ch(2, "Это всё, что у нас осталось", "1:32:19", "sub"), slug: "epizod-2", label: "Эпизод II" },
    { ...ch(3, "Глубина", "1:19:49", "sub"), slug: "epizod-3", label: "Эпизод III" },
  ],
  "igry-bogov": [
    { ...ch(1, "Название появится позже", "1:10:00", "free"), formats: ["audio", "text"] },
    { ...ch(2, "Первый наставник", "1:15:05", "free"), formats: ["audio", "text"] },
    { ...ch(3, "Название появится позже", "1:12:00", "sub"), formats: ["audio", "text"] },
  ],
  // Сборник рассказов: у каждого рассказа своя страница
  "istorii-so-vkusom": [
    { ...ch(1, "История со вкусом реальности", "4:36", "free"), slug: "vkus-realnosti", label: "Рассказ", formats: ["audio", "text"] },
    { ...ch(2, "История со вкусом культуры", "9:00", "free"), slug: "vkus-kultury", label: "Рассказ", formats: ["audio", "text"] },
  ],
  // пример книги, где видео есть только у одной главы
  "lyudi-nelyudi-2": [
    ch(1, "Название появится позже", "1:00:00", "free"),
    { ...ch(2, "Название появится позже", "1:00:00", "free"), formats: ["audio", "video"] },
    ch(3, "Название появится позже", "1:00:00", "free"),
    ch(4, "Название появится позже", "1:00:00", "free"),
  ],
  "ya-svoboden": [1, 2, 3, 4, 5].map((n) => ({
    slug: `seriya-${n}`,
    label: `Серия ${n}`,
    title: "Название появится позже",
    annotation: ANNOT,
    duration: "0:12",
    formats: ["video"] as Format[],
    access: (n <= 2 ? "free" : "sub") as Access, // две первые серии бесплатно
  })),
};

// Для книг без списка глав — несколько тестовых глав, чтобы было что показать
for (const w of works) {
  w.unit = w.unit || (w.slug === "ya-svoboden" ? "серия" : w.slug === "istorii-so-vkusom" ? "рассказ" : "глава");
  const list =
    chaptersBySlug[w.slug] ??
    [1, 2, 3, 4].map((n) => ({ ...ch(n, "Название появится позже", "1:00:00", w.access), formats: w.formats }));
  // у сериала бесплатность задаётся по сериям, у книг — одна на всю книгу
  w.chapters = w.unit === "серия" ? list : list.map((c) => ({ ...c, access: w.access }));
}

export const getWork = (slug: string) => works.find((w) => w.slug === slug);
export const getChapter = (w: Work, slug: string) => w.chapters?.find((c) => c.slug === slug);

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
