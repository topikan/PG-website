"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { slides } from "@/data/works";
import { IconChevron } from "./Icons";

// Баннер новинок в шапке (на макете автора — справа от логотипа).
// Фон — заглушка, пока автор не пришлёт баннеры 1920×800.
export default function Slider() {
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
    <div
      className="slider"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="карусель"
    >
      <div className="slider__bg" key={i} />
      <Link href={`/book/${s.slug}/`} className="slider__content" key={`c${i}`}>
        <div className="slider__kicker">{s.kicker}</div>
        <div className="slider__title">{s.title}</div>
      </Link>
      <button className="slider__arrow slider__arrow--prev" aria-label="Назад" onClick={() => setI((i - 1 + n) % n)}>
        <IconChevron dir="left" size={30} />
      </button>
      <button className="slider__arrow slider__arrow--next" aria-label="Вперёд" onClick={() => setI((i + 1) % n)}>
        <IconChevron size={30} />
      </button>
      <div className="slider__dots">
        {slides.map((_, k) => (
          <button key={k} className={k === i ? "is-active" : ""} aria-label={`Слайд ${k + 1}`} onClick={() => setI(k)} />
        ))}
      </div>
    </div>
  );
}
