import type { DatabaseSync } from "node:sqlite";
import { MOY_PUT, ZOLOTYE_NITI } from "@/data/works";

/*
  Разовые правки данных, которые автор уже сохранил в админке (встроенные данные в коде правятся отдельно).
  Каждая выполняется один раз (таблица migrations). Прежнее содержимое раздела сохраняется в content_prev —
  на случай, если что-то нужно будет вернуть вручную. В журнал админки пишется одна строка.
*/
type Fix = { name: string; note: string; run: (key: string, v: unknown) => unknown | undefined };

const QUOTES = /[«»“”„]/g;
const straight = (v: unknown): unknown =>
  typeof v === "string" ? v.replace(QUOTES, '"') : Array.isArray(v) ? v.map(straight) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, straight(x)])) : v;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

const FIXES: Fix[] = [
  {
    // «Послесловие»: без номеров перед названиями, новые рассказы — наверх, пояснение над списком
    name: "2026-12-17-posleslovie",
    note: "Послесловие: убраны номера рассказов, новые добавляются сверху",
    run: (key, v) => {
      if (key !== "catalog" || !Array.isArray(v)) return;
      let changed = false;
      const out = v.map((w) => {
        if (!isObj(w) || w.slug !== "posleslovie") return w;
        changed = true;
        const chapters = Array.isArray(w.chapters) ? w.chapters.map((c) => (isObj(c) && typeof c.label === "string" && /^\s*\d+\s*\.?\s*$/.test(c.label) ? { ...c, label: "" } : c)) : w.chapters;
        return {
          ...w,
          chapters,
          newestFirst: true,
          listNote: typeof w.listNote === "string" && w.listNote ? w.listNote : "Произведения данного сборника публикуются по принципу: новые сверху, старые опускаются вниз.",
        };
      });
      return changed ? out : undefined;
    },
  },
  {
    // магнитики и значки — скрыты, пока автор не узнает цену (описания и фото остаются)
    name: "2026-12-17-shop-hide-souvenirs",
    note: "Магазин: магнитики и значки скрыты до уточнения цены (их описания сохранены)",
    run: (key, v) => {
      if (key === "shop" && Array.isArray(v)) {
        let changed = false;
        const out = v.map((p) => (isObj(p) && (p.cat === "magnets" || p.cat === "badges") && !p.off ? ((changed = true), { ...p, off: true }) : p));
        return changed ? out : undefined;
      }
      if (key === "shopInfo" && isObj(v) && Array.isArray(v.subs)) {
        let changed = false;
        const subs = v.subs.map((s) => (isObj(s) && (s.id === "magnets" || s.id === "badges") && !s.soon ? ((changed = true), { ...s, soon: "Скоро появятся" }) : s));
        return changed ? { ...v, subs } : undefined;
      }
    },
  },
  {
    // текст под ценой на странице подписки — по просьбе автора
    name: "2026-12-17-sub-perk",
    note: "Подписка: обновлён текст про автосписания",
    run: (key, v) => {
      if (key !== "pages" || !isObj(v) || !isObj(v.sub) || !Array.isArray(v.sub.perks)) return;
      let changed = false;
      const perks = v.sub.perks.map((p) => (typeof p === "string" && p.startsWith("Без автосписаний: платите переводом, когда удобно") ? ((changed = true), "Без автосписаний: платите переводом, за 3 дня напомним о продлении подписки") : p));
      return changed ? { ...v, sub: { ...v.sub, perks } } : undefined;
    },
  },
  {
    // «Мой Путь» — записи 1–18 по сезонам (новые сверху), «Золотые Нити» — 6 глав; описания и обложки автор ведёт сам
    name: "2026-12-18-moy-put-zolotye-niti",
    note: "Мой Путь: добавлены записи 1–18 (сезоны 2026 и 2025); Золотые Нити: добавлены 6 глав",
    run: (key, v) => {
      if (key !== "catalog" || !Array.isArray(v)) return;
      let changed = false;
      const out: unknown[] = v.map((w) => {
        if (!isObj(w)) return w;
        const ch = Array.isArray(w.chapters) ? w.chapters : [];
        // «Мой Путь»: заменяем только заготовку (пусто или одна запись «Сезон 2027»), свои правки автора не трогаем
        if (w.slug === "moy-put" && (ch.length === 0 || (ch.length <= 1 && ch.every((c) => isObj(c) && String(c.slug).startsWith("2027"))))) {
          changed = true;
          return { ...w, chapters: MOY_PUT, newestFirst: true };
        }
        if (typeof w.title === "string" && /золот\S*\s+нит/i.test(w.title) && ch.length === 0) {
          changed = true;
          return { ...w, chapters: ZOLOTYE_NITI, unit: w.unit || "глава" };
        }
        return w;
      });
      if (!out.some((w) => isObj(w) && typeof w.title === "string" && /золот\S*\s+нит/i.test(w.title))) {
        changed = true;
        out.push({ slug: "zolotye-niti", title: "Золотые Нити", short: "Описание появится позже", formats: ["audio"], access: "free", tint: "#3a2a10", unit: "глава", chapters: ZOLOTYE_NITI });
      }
      return changed ? out : undefined;
    },
  },
  {
    // на сайте кавычки только прямые "" (просьба автора)
    name: "2026-12-17-quotes",
    note: "Кавычки во всех текстах заменены на прямые \"\"",
    run: (_key, v) => {
      const j = JSON.stringify(v);
      return /[«»“”„]/.test(j) ? straight(v) : undefined;
    },
  },
  {
    // «Посвящая …» стояло пометкой справа от названия — переносим в пояснение над надписью доступа (просьба автора)
    name: "2026-12-19-dedication-to-info",
    note: "Пометки \"Посвящая …\" перенесены под название (пояснение над надписью доступа)",
    run: (key, v) => {
      if (key !== "catalog" || !Array.isArray(v)) return;
      let changed = false;
      const out = v.map((w) => {
        if (!isObj(w) || !Array.isArray(w.chapters)) return w;
        const chapters = w.chapters.map((c) => {
          if (!isObj(c) || typeof c.tag !== "string" || !/посвящ/i.test(c.tag)) return c;
          changed = true;
          const info = typeof c.info === "string" && c.info.trim() ? `${c.tag.trim()}\n${c.info}` : c.tag.trim();
          const { tag: _tag, ...rest } = c;
          void _tag;
          return { ...rest, info };
        });
        return { ...w, chapters };
      });
      return changed ? out : undefined;
    },
  },
  {
    // «Пятиминутка»: аудио и видео одним списком, как в «Послесловии»; «Я уничтожу ваш мир!» — видео
    name: "2026-12-19-pyatiminutka-mixed",
    note: "Пятиминутка: аудио и видео одним списком; \"Я уничтожу ваш мир!\" отмечено как видео",
    run: (key, v) => {
      if (key !== "catalog" || !Array.isArray(v)) return;
      let changed = false;
      const out = v.map((w) => {
        if (!isObj(w) || w.slug !== "pyatiminutka") return w;
        changed = true;
        const chapters = Array.isArray(w.chapters)
          ? w.chapters.map((c) => {
              if (!isObj(c) || typeof c.title !== "string" || !/уничтожу\s+ваш\s+мир/i.test(c.title)) return c;
              const formats = Array.isArray(c.formats) ? c.formats : [];
              if (formats.length === 1 && formats[0] === "video") return c;
              const open = isObj(c.open) ? c.open : {};
              const lvl = open.video ?? open.audio ?? Object.values(open)[0];
              const files = isObj(c.files) && c.files.audio && !c.files.video ? { ...c.files, video: c.files.audio, audio: undefined } : c.files;
              return { ...c, formats: ["video"], ...(lvl ? { open: { video: lvl } } : {}), ...(files ? { files } : {}) };
            })
          : w.chapters;
        return { ...w, mixed: true, chapters };
      });
      return changed ? out : undefined;
    },
  },
  {
    // автор отказался от донатов через Telegram-бота и Boosty: только карта, ЮMoney и Tribute
    name: "2026-12-19-no-tg-boosty-donate",
    note: "Убраны донаты через Telegram-бота и Boosty, ссылка на Boosty выключена",
    run: (key, v) => {
      if (key !== "links" || !isObj(v)) return;
      const bad = (x: unknown) => isObj(x) && (x.icon === "boosty" || x.icon === "telegram" || /boosty\.to|t\.me\//i.test(String(x.href || "")));
      const donate = Array.isArray(v.donate) ? v.donate.filter((x) => !bad(x)) : v.donate;
      const offBoosty = (l: unknown) =>
        Array.isArray(l) ? l.map((x) => (isObj(x) && (x.icon === "boosty" || /boosty\.to/i.test(String(x.href || ""))) ? { ...x, off: true } : x)) : l;
      return { ...v, donate, channels: offBoosty(v.channels), personal: offBoosty(v.personal) };
    },
  },
];

export function migrate(d: DatabaseSync) {
  d.exec(`
    CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY, t INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS content_prev (id INTEGER PRIMARY KEY, t INTEGER NOT NULL, key TEXT NOT NULL, json TEXT NOT NULL, reason TEXT NOT NULL);
  `);
  const done = new Set((d.prepare("SELECT name FROM migrations").all() as { name: string }[]).map((r) => r.name));
  for (const f of FIXES) {
    if (done.has(f.name)) continue;
    const now = Date.now();
    d.exec("BEGIN");
    try {
      const rows = d.prepare("SELECT key, json FROM content").all() as { key: string; json: string }[];
      let touched = 0;
      for (const r of rows) {
        let v: unknown;
        try {
          v = JSON.parse(r.json);
        } catch {
          continue;
        }
        const next = f.run(r.key, v);
        if (next === undefined) continue;
        const json = JSON.stringify(next);
        if (json === r.json) continue;
        d.prepare("INSERT INTO content_prev (t, key, json, reason) VALUES (?, ?, ?, ?)").run(now, r.key, r.json, f.name);
        d.prepare("UPDATE content SET json = ?, updated = ? WHERE key = ?").run(json, now, r.key);
        touched++;
      }
      if (touched) d.prepare("INSERT INTO admin_log (t, who, text) VALUES (?, ?, ?)").run(now, "Сайт (обновление)", f.note);
      d.prepare("INSERT INTO migrations (name, t) VALUES (?, ?)").run(f.name, now);
      d.exec("COMMIT");
    } catch (e) {
      d.exec("ROLLBACK");
      console.error(`Миграция ${f.name} не выполнена:`, e);
    }
  }
}
