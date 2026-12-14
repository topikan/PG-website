"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { slides, works } from "@/data/works";
import { asset } from "@/lib/asset";
import { IconChevron } from "./Icons";
import { useAccount } from "./RoleProvider";
import { getOverrides } from "@/lib/overrides";

// Баннер новинок в шапке (на макете автора — справа от логотипа).
// Фон — заглушка, пока автор не пришлёт баннеры 1920×800.
export default function Slider() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const { adult, ready } = useAccount();
  const off = ready ? getOverrides().slidesOff || [] : [];
  // выключенные в админке слайды не показываем; кто скрыл 18+ — не видит их и в баннере
  const on = slides.filter((x) => !off.includes(x.slug));
  const list0 = on.length ? on : slides;
  const list = adult === "hide" ? list0.filter((x) => !works.find((w) => w.slug === x.slug)?.adult) : list0;
  const n = list.length;

  useEffect(() => {
    if (paused) return;
    if (n < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % n), 7000);
    return () => clearInterval(t);
  }, [paused, n]);

  if (!n) return <div className="slider" aria-hidden />;
  const s = list[i % n];
  const work = works.find((w) => w.slug === s.slug);
  const cover = work?.cover;

  return (
    <div
      className="slider"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="карусель"
    >
      <div className="slider__bg" key={i}>
        {/* пока нет баннеров 1920×800 — справа широкой полосой идёт кадр из обложки,
            плавно уходящий в темноту под текстом */}
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="slider__art"
            src={asset(`${cover}-1200.webp`)}
            srcSet={`${asset(`${cover}-600.webp`)} 600w, ${asset(`${cover}-1200.webp`)} 1200w`}
            sizes="(max-width: 640px) 100vw, 60vw"
            style={work?.bannerPos ? { objectPosition: work.bannerPos } : undefined}
            alt=""
          />
        )}
      </div>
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
        {list.map((_, k) => (
          <button key={k} className={k === i % n ? "is-active" : ""} aria-label={`Слайд ${k + 1}`} onClick={() => setI(k)} />
        ))}
      </div>
    </div>
  );
}
