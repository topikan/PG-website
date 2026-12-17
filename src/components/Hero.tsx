"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { catalog, useCatalogVersion } from "@/lib/catalog";
import { liveSlides, loadBanners, posStyle, slidePos, useBannersVersion } from "@/lib/banners";
import { coverSrc } from "@/lib/asset";
import { IconChevron } from "./Icons";
import { useAccount } from "./RoleProvider";

// Баннер новинок в шапке (на макете автора — справа от логотипа).
// Фон — заглушка, пока автор не пришлёт баннеры 1920×800.
export default function Slider() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const { adult, ready } = useAccount();
  useCatalogVersion(ready);
  useBannersVersion();
  const works = catalog();
  // новинки (сами, из каталога) + слайды автора; кто скрыл 18+ — не видит их и в баннере
  const bs = loadBanners();
  const list0 = liveSlides(works, bs);
  const list = adult === "hide" ? list0.filter((x) => !works.find((w) => w.slug === x.slug)?.adult) : list0;
  const n = list.length;

  useEffect(() => {
    if (paused) return;
    if (n < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % n), 7000);
    return () => clearInterval(t);
  }, [paused, n]);

  // пока не пришли данные из админки — пустая рамка (иначе на секунду мелькают встроенные слайды)
  if (!ready || !n) return <div className="slider" aria-hidden />;
  const s = list[i % n];
  const work = works.find((w) => w.slug === s.slug);
  const cover = s.image || work?.cover;
  // своя ссылка — только адрес сайта или https://, иначе на главную
  const href = s.slug ? `/book/${s.slug}/` : s.href && (/^https?:\/\//.test(s.href) || (s.href.startsWith("/") && !s.href.startsWith("//"))) ? s.href : "/";
  const external = /^https?:\/\//.test(href);

  const label = [s.kicker, s.title, s.text].filter(Boolean).join(". ");
  // Баннер — просто картинка, которая ведёт на книгу: без надписей и затемнений (картинки делает автор).
  // Пока своей картинки нет — кадр из обложки.
  const pic = cover && (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="slider__pic-img"
      src={coverSrc(cover, 1200)}
      srcSet={cover.startsWith("data:") ? undefined : `${coverSrc(cover, 600)} 600w, ${coverSrc(cover, 1200)} 1200w`}
      sizes="(max-width: 640px) 100vw, 60vw"
      style={posStyle(slidePos(s, work, bs))}
      alt=""
      draggable={false}
    />
  );

  return (
    <div
      className="slider"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="карусель"
    >
      {external ? (
        <a href={href} className="slider__pic" key={i} target="_blank" rel="noopener noreferrer" aria-label={label}>
          {pic}
        </a>
      ) : (
        <Link href={href} className="slider__pic" key={i} aria-label={label}>
          {pic}
        </Link>
      )}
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
