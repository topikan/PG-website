"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { asset } from "@/lib/asset";
import { slides, stats } from "@/data/works";
import { Badge } from "./WorkCard";
import { IconChevron, IconPlay } from "./Icons";

const fmt = (n: number) => n.toLocaleString("ru-RU");

export default function Hero() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = slides.length;

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setI((v) => (v + 1) % n), 7000);
    return () => clearInterval(t);
  }, [paused, n]);

  const s = slides[i];

  return (
    <section className="hero block">
      <div className="hero__brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={asset("/brand/pg-logo-compact.svg")} alt="Паль Городенский — писатель-декламатор" className="hero__logo" />
        <dl className="stats">
          <div>
            <dt>Зарегистрировано</dt>
            <dd>{fmt(stats.registered)}</dd>
          </div>
          <div>
            <dt>Подписчиков</dt>
            <dd>{fmt(stats.subscribers)}</dd>
          </div>
        </dl>
      </div>

      <div
        className="slider"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        aria-roledescription="карусель"
      >
        <div className="slider__bg" key={i} />
        <div className="slider__content" key={`c${i}`}>
          <div className="slider__kicker">{s.kicker}</div>
          <h1 className="slider__title">{s.title}</h1>
          <div className="slider__meta">
            <Badge access={s.access} />
            <span>{s.text}</span>
          </div>
          <div className="slider__actions">
            <Link href={`/book/${s.slug}/`} className="btn btn--red">
              <IconPlay size={16} /> Слушать
            </Link>
            <Link href={`/book/${s.slug}/`} className="btn btn--ghost">
              Подробнее
            </Link>
          </div>
        </div>
        <button className="slider__arrow slider__arrow--prev" aria-label="Назад" onClick={() => setI((i - 1 + n) % n)}>
          <IconChevron dir="left" size={26} />
        </button>
        <button className="slider__arrow slider__arrow--next" aria-label="Вперёд" onClick={() => setI((i + 1) % n)}>
          <IconChevron size={26} />
        </button>
        <div className="slider__dots">
          {slides.map((_, k) => (
            <button
              key={k}
              className={k === i ? "is-active" : ""}
              aria-label={`Слайд ${k + 1}`}
              onClick={() => setI(k)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
