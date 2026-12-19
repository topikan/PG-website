"use client";

/*
  Новости автора — лента как во ВК или Boosty: заголовок, текст, картинка, комментарии.
  В прототипе хранятся в этом браузере (pg-news), на сервере — в базе.
*/
import { useEffect, useState } from "react";
import { isHydrated } from "./overrides";
import { isUploaded, storeGet, storePut } from "./store";

export type Post = {
  id: string;
  title: string;
  text: string;
  image?: string;
  created: number;
  demo?: boolean;
};

const KEY = "pg-news";
const EVT = "pg-news";
const DAY = 86400000;

function demo(): Post[] {
  const now = Date.now();
  return [
    {
      id: "n2",
      title: "Вышла вторая глава «Последних времён II»",
      text: "Друзья, вторая глава второй части уже на сайте! Первая глава открыта всем, вторая — после бесплатной регистрации.\n\nСлушайте в наушниках — так лучше слышно всё, что происходит вокруг героев. Жду ваших впечатлений в комментариях.",
      created: now - 2 * DAY,
      demo: true,
    },
    {
      id: "n1",
      title: "Сайт открыт",
      text: "Теперь всё моё творчество в одном месте: аудиофильмы, тексты и видео. Регистрируйтесь, подписывайтесь на новости и следите за новыми главами — уведомление придёт само.",
      created: now - 6 * DAY,
      demo: true,
    },
  ];
}

const isPosts = (v: unknown): v is Post[] =>
  Array.isArray(v) &&
  v.every(
    (p) =>
      p &&
      typeof p.id === "string" &&
      typeof p.title === "string" &&
      typeof p.text === "string",
  );

export function loadNews(): Post[] {
  if (typeof window === "undefined" || !isHydrated()) return [];
  try {
    const v = storeGet<Post[]>("news");
    if (isPosts(v))
      return v
        .map((p) => ({
          ...p,
          created: Number(p.created) || 0,
          image: isUploaded(p.image) ? p.image : undefined,
        }));
    // порядок — как в админке (автор двигает новости вверх/вниз; новые встают наверх)
  } catch {}
  return [];
}

export function saveNews(list: Post[]) {
  void storePut("news", list);
}

export function useNewsVersion() {
  const [v, setV] = useState(0);
  useEffect(() => {
    const on = () => setV((x) => x + 1);
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  return v;
}
