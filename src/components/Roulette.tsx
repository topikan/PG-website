"use client";

import { useEffect, useRef, useState } from "react";

/*
  «Розыгрыш платных подписок» — небольшое окошко в шапке под счётчиками, видно всем.
  Кнопка раскрывает пояснение (само сворачивается через полминуты или повторным нажатием),
  ниже — победитель этого месяца.
*/
const TEXT =
  "В последний день каждого месяца официальный сайт Паля Городенского проводит розыгрыш платной подписки. Портал случайным образом выбирает одного зарегистрированного пользователя (для участия необходимо пройти бесплатную регистрацию на сайте) и дарит ему платную подписку сроком на один месяц. Победитель получает уведомление на электронную почту, его индивидуальный счётчик платной подписки обновляется, а его аккаунт отображается здесь.";

export default function Roulette() {
  const [info, setInfo] = useState<{ winner: string | null; next: number } | null>(null);
  const [open, setOpen] = useState(false);
  const t = useRef(0);
  useEffect(() => {
    let live = true;
    const load = () =>
      fetch(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/roulette/`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => live && d && setInfo({ winner: typeof d.winner === "string" ? d.winner : null, next: Number(d.next) || 0 }))
        .catch(() => {});
    load();
    const iv = setInterval(load, 10 * 60000);
    return () => {
      live = false;
      clearInterval(iv);
      clearTimeout(t.current);
    };
  }, []);
  const toggle = () => {
    clearTimeout(t.current);
    setOpen((o) => {
      if (!o) t.current = window.setTimeout(() => setOpen(false), 30000);
      return !o;
    });
  };
  const nextDate = info?.next ? new Date(info.next).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Europe/Moscow" }) : "";
  return (
    <div className={`roul ${open ? "is-open" : ""}`}>
      <button className="roul__btn" onClick={toggle} aria-expanded={open}>
        <span aria-hidden>🎲</span> РОЗЫГРЫШ ПЛАТНЫХ ПОДПИСОК
      </button>
      <div className="roul__more" hidden={!open}>
        <p>{TEXT}</p>
      </div>
      <div className="roul__win">
        {info?.winner ? (
          <>
            <span className="roul__k">Победитель этого месяца!</span>
            <b className="roul__nick">{info.winner}</b>
          </>
        ) : (
          <span className="roul__k">{nextDate ? `Ближайший розыгрыш — ${nextDate}` : "Розыгрыш — в последний день месяца"}</span>
        )}
      </div>
    </div>
  );
}
