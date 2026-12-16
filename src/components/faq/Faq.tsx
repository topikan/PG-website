"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/*
  Вопросы и ответы. Статью «Что такое аудиофильмы» пока написали мы — автор заменит своим текстом.
  У каждой статьи свой адрес (#audiofilm), на неё ведут ссылки со страниц книг.
*/
type Item = { id: string; q: string; a: React.ReactNode };

const items: Item[] = [
  {
    id: "audiofilm",
    q: "Что такое аудиофильмы Городенского",
    a: (
      <>
        <p>
          Аудиофильм — это больше, чем аудиокнига. Текст не просто читается вслух: каждый персонаж звучит своим голосом,
          вокруг слышен мир, в котором происходит история, — шаги, ветер, выстрелы, гул пустых городов, а музыка ведёт
          настроение от сцены к сцене.
        </p>
        <p>
          Автор сам пишет истории и сам их озвучивает. Получается кино без картинки: сюжет держит так же, как
          фильм, а образы дорисовывает ваше воображение.
        </p>
        <p>
          Слушать лучше в наушниках — так слышны все детали и объём звука. Плеер на сайте продолжает играть, когда вы
          переходите между страницами, а место, где остановились, запоминается.
        </p>
      </>
    ),
  },
  {
    id: "access",
    q: "Что открыто без регистрации, а что — после неё",
    a: (
      <p>
        Под каждым эпизодом написано, кому он открыт. Зелёным — открыт сейчас. «Откроется после бесплатной регистрации» —
        достаточно завести аккаунт. «Откроется после оформления подписки» — нужна{" "}
        <Link href="/subscribe/">подписка</Link>. Некоторые эпизоды есть только в бумажной версии книги — их можно заказать
        в <Link href="/shop/">магазине</Link>.
      </p>
    ),
  },
  {
    id: "subscribe",
    q: "Сколько стоит подписка и как оплатить",
    a: (
      <p>
        3$ в месяц или 30$ в год, оплата переводом — без автосписаний. Картой Мир и через ЮMoney платите эквивалент в рублях — сумма указана при оплате. Выберите срок и способ на странице{" "}
        <Link href="/subscribe/">«Подписка»</Link>, переведите и нажмите «Я оплатил». Подписка включится после проверки,
        обычно в течение дня.
      </p>
    ),
  },
  {
    id: "download",
    q: "Можно ли скачать книги или аудио",
    a: <p>Нет. Всё творчество доступно только на сайте: слушать, читать и смотреть можно онлайн.</p>,
  },
  {
    id: "shortcut",
    q: "Как поставить сайт на рабочий стол или экран телефона",
    a: (
      <p>
        Нажмите «Ярлык на рабочий стол» вверху сайта (на телефоне — в меню). Появится значок «ПГ», и сайт будет
        открываться как отдельное приложение.
      </p>
    ),
  },
  {
    id: "comments",
    q: "Кто может оставлять комментарии",
    a: <p>Все зарегистрированные. У подписчиков рядом с аватаром — звезда. Новые комментарии показываются сверху.</p>,
  },
];

export default function Faq() {
  // можно открыть сколько угодно вопросов сразу
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (id: string, on: boolean) =>
    setOpen((prev) => {
      if (prev.has(id) === on) return prev;
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  // открыть вопрос из адреса (/faq/#audiofilm)
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      if (items.some((i) => i.id === h)) {
        toggle(h, true);
        setTimeout(() => document.getElementById(h)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
      }
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  const all = open.size === items.length;

  return (
    <div className="container page">
      <div className="faq__head">
        <h1 className="page__title">Вопросы и ответы</h1>
        <button className="btn btn--ghost btn--sm" onClick={() => setOpen(all ? new Set() : new Set(items.map((i) => i.id)))}>
          {all ? "Свернуть все" : "Раскрыть все"}
        </button>
      </div>
      {/* две колонки: первая половина вопросов слева, вторая справа — при раскрытии вопросы не перескакивают */}
      <div className="faq">
        {[items.slice(0, Math.ceil(items.length / 2)), items.slice(Math.ceil(items.length / 2))].map((col, n) => (
          <div className="faq__col" key={n}>
            {col.map((it) => (
              // ответ раскрывается плавно, ничего вокруг не дёргается
              <div key={it.id} id={it.id} className={`subfaq__item faq__item ${open.has(it.id) ? "is-open" : ""}`}>
                <button
                  type="button"
                  className="faq__q"
                  aria-expanded={open.has(it.id)}
                  aria-controls={`${it.id}-a`}
                  onClick={() => toggle(it.id, !open.has(it.id))}
                >
                  {it.q}
                </button>
                <div className="faq__wrap" id={`${it.id}-a`} role="region" aria-hidden={!open.has(it.id)}>
                  <div className="faq__inner">
                    <div className="faq__a">{it.a}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="faq__more">
        Не нашли ответ? <Link href="/contacts/">Напишите автору</Link>
      </p>
    </div>
  );
}
