"use client";

import { useEffect, useState } from "react";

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
    };
  }, []);
  const toggle = () => setOpen((o) => !o);
  // открытое описание само закрывается через 10 секунд (и на компьютере, и на телефоне)
  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => setOpen(false), 10000);
    return () => clearTimeout(id);
  }, [open]);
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
            <span className="roul__k">Победитель этого месяца:</span>
            <b className="roul__nick">{info.winner}</b>
            {nextDate && <span className="roul__next">Следующий победитель будет определён {nextDate}</span>}
          </>
        ) : (
          <>
            <span className="roul__k">Победитель этого месяца:</span>
            <b className="roul__nick roul__nick--wait">{nextDate ? `будет определён ${nextDate}` : "будет определён в последний день месяца"}</b>
          </>
        )}
      </div>
    </div>
  );
}

