"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Helper } from "@/data/pages";
import { siteThanks, useSiteVersion } from "@/lib/site";
import { markThanksSeen } from "@/lib/updates";
import { useAccount } from "../RoleProvider";
import { isMedia, mediaSrc } from "@/lib/store";
import { IconHeart } from "../Icons";
import Rich from "../Rich";
import Comments from "../comments/Comments";

// длинное письмо не влезает в узкую колонку — карточка становится шире
const thankSize = (text?: string) => {
  const n = (text || "").replace(/\s+/g, " ").trim().length;
  return n > 420 ? " thank--wide" : n > 180 ? " thank--mid" : "";
};

function Card({ h, extra = "" }: { h: Helper; extra?: string }) {
  return (
    <article className={"thank" + thankSize(h.text) + extra}>
      {h.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="thank__photo" src={isMedia(h.photo) ? mediaSrc(h.photo) : h.photo} alt="" />
      ) : (
        <div className="thank__mark" aria-hidden>
          {h.name.replace(/[^A-Za-zА-Яа-яЁё0-9]/g, "").slice(0, 1).toUpperCase() || "♥"}
        </div>
      )}
      <h2 className="thank__name">{h.name}</h2>
      {h.role && <div className="thank__role">{h.role}</div>}
      {h.text && (
        <div className="thank__text">
          <Rich text={h.text} />
        </div>
      )}
      {h.id && <ThankComments slug={`thanks-${h.id}`} />}
    </article>
  );
}

// комментарии под благодарностью: свёрнуты, открываются по нажатию (видят и пишут зарегистрированные)
function ThankComments({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="thank__cmts">
      <button className="thank__cmts-btn" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? "Скрыть комментарии" : "Комментарии"}
      </button>
      {open && <Comments slug={slug} bare membersOnly />}
    </div>
  );
}

const isLetter = (h: Helper) => thankSize(h.text) === " thank--wide";
const GAP = 16;

/* Длинные письма — колонкой слева, короткие карточки — справа в два столбца,
   ровно на высоту писем. Что не влезло по высоте — сеткой ниже.
   На планшете и телефоне — всё друг под другом. */
function Helpers({ list }: { list: Helper[] }) {
  const letters = list.filter(isLetter);
  const cards = list.filter((h) => !isLetter(h));
  const leftRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [side, setSide] = useState(-1); // сколько коротких справа; -1 — ещё не посчитано / узкий экран

  const extraRef = useRef(0); // на сколько колонка писем сейчас растянута сверх своей высоты

  const calc = useCallback(() => {
    const left = leftRef.current;
    const m = measureRef.current;
    if (!left || !m || window.innerWidth <= 1024) {
      extraRef.current = 0;
      return setSide(-1);
    }
    const H = left.offsetHeight - extraRef.current; // естественная высота писем
    const els = Array.from(m.children) as HTMLElement[];
    // берём столько рядов, чтобы высота справа была ближе всего к высоте писем
    let used = 0;
    let best = Math.min(2, els.length);
    let bestDiff = Infinity;
    for (let i = 0; i < els.length; i += 2) {
      used += (i ? GAP : 0) + Math.max(els[i].offsetHeight, els[i + 1]?.offsetHeight || 0);
      const diff = Math.abs(used - H);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = Math.min(i + 2, els.length);
      }
      if (used > H) break;
    }
    let total = 0;
    for (let i = 0; i < best; i += 2) total += (i ? GAP : 0) + Math.max(els[i].offsetHeight, els[i + 1]?.offsetHeight || 0);
    extraRef.current = Math.max(0, total - H);
    setSide(best);
  }, []);

  useLayoutEffect(() => {
    calc();
    const ro = new ResizeObserver(calc);
    if (leftRef.current) ro.observe(leftRef.current);
    window.addEventListener("resize", calc);
    document.fonts?.ready.then(calc);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", calc);
    };
  }, [calc, list]);

  if (!letters.length || !cards.length) {
    return (
      <div className="thanks__grid">
        {list.map((h, i) => (
          <Card key={i} h={h} />
        ))}
      </div>
    );
  }

  const split = side > 0;
  const right = split ? cards.slice(0, side) : [];
  const rest = split ? cards.slice(side) : cards;
  return (
    <>
      <div className={"thanks__split" + (split ? "" : " is-stack")}>
        <div className="thanks__letters" ref={leftRef}>
          {letters.map((h, i) => (
            <Card key={i} h={h} />
          ))}
        </div>
        <div className="thanks__side">
          {split && (
            <div className="thanks__cards">
              {right.map((h, i) => (
                <Card key={i} h={h} extra={right.length % 2 && i === right.length - 1 ? " thank--span" : ""} />
              ))}
            </div>
          )}
          <div className="thanks__measure" ref={measureRef} aria-hidden>
            {cards.map((h, i) => (
              <Card key={i} h={h} />
            ))}
          </div>
        </div>
      </div>
      {rest.length > 0 && (
        <div className="thanks__grid">
          {rest.map((h, i) => (
            <Card key={i} h={h} />
          ))}
        </div>
      )}
    </>
  );
}

/* 🤝 Благодарность платным подписчикам — колонка сбоку, видна всегда (даже пока список пуст).
   Текст пишет автор, ники сайт берёт сам: действующие подписки (и забаненные на время или пожизненно — тоже),
   обновляется раз в минуту. Список прокручивается внутри колонки. */
const PATRONS_TEXT =
  "Автор сердечно благодарит всех за платную подписку. Это помогает полноценно заниматься творчеством, позволяет улучшать качество проектов, а также ускоряет выходы новых произведений.";
function Patrons({ title, text }: { title: string; text: string }) {
  const [nicks, setNicks] = useState<string[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/stats/patrons/", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => alive && d && Array.isArray(d.nicks) && setNicks(d.nicks.filter((x: unknown) => typeof x === "string")))
        .catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  return (
    <aside className="patronbox" aria-label="Платным подписчикам">
      <div className="patronbox__top">
        <span className="patronbox__ico" aria-hidden>
          🤝
        </span>
        <h2 className="patronbox__title">{title || "Платным подписчикам"}</h2>
      </div>
      <div className="patronbox__text">
        <Rich text={text || PATRONS_TEXT} />
      </div>
      <div className="patronbox__listwrap">
        <div className="patronbox__count">Платные подписчики{nicks ? `: ${nicks.length}` : ""}</div>
        {nicks && nicks.length > 0 ? (
          <ul className="patronbox__list">
            {nicks.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        ) : (
          <p className="patronbox__empty">{nicks ? "Здесь появятся ники платных подписчиков." : "Загрузка…"}</p>
        )}
      </div>
      <ThankComments slug="thanks-patrons" />
    </aside>
  );
}

// «Благодарности» — список ведёт автор в админке («Страницы» → «Благодарности»)
export default function Thanks() {
  useSiteVersion();
  const { ready } = useAccount();
  const t = siteThanks();
  // зашёл в «Благодарности» — точка на вкладке пропадает
  useEffect(() => {
    if (ready) markThanksSeen();
  }, [ready, t.helpers.length]);
  const empty = !t.helpers.length;
  return (
    <div className="container page thanks">
      <section className="thanks__hero">
        <IconHeart size={24} />
        <h1 className="thanks__title">Благодарности</h1>
        {t.lead && (
          <div className="thanks__lead">
            <Rich text={t.lead} />
          </div>
        )}
      </section>

      <div className="thanks__cols">
        <div className="thanks__main">
          {empty && <p className="thanks__empty">Скоро здесь появятся имена людей, которые помогают автору.</p>}
          {t.helpers.length > 0 && <Helpers list={t.helpers} />}
        </div>
        <Patrons title={t.patronsTitle} text={t.patronsText} />
      </div>
    </div>
  );
}
