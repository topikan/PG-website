"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconChevron, IconClose } from "../Icons";

/*
  Просмотр фото товара на весь экран: стрелки и свайп — листать,
  нажатие на фото — приблизить (и рассматривать, водя мышкой / пальцем), Esc — закрыть.
*/
export default function Lightbox({ srcs, start, onClose }: { srcs: string[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(start);
  const [zoom, setZoom] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  const touch = useRef<{ x: number; y: number } | null>(null);
  const n = srcs.length;
  const go = (d: number) => {
    setZoom(false);
    setI((x) => (x + d + n) % n);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const at = (x: number, y: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setOrigin(`${((x - r.left) / r.width) * 100}% ${((y - r.top) / r.height) * 100}%`);
  };

  return createPortal(
    <div className="lbox" role="dialog" aria-modal="true" aria-label="Фото товара" onClick={onClose}>
      <button className="lbox__close" aria-label="Закрыть" onClick={onClose}>
        <IconClose size={26} />
      </button>
      <div
        className={`lbox__stage ${zoom ? "is-zoom" : ""}`}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
        onTouchMove={(e) => zoom && at(e.touches[0].clientX, e.touches[0].clientY, e.currentTarget)}
        onTouchEnd={(e) => {
          const t = touch.current;
          touch.current = null;
          if (!t || zoom) return;
          const dx = e.changedTouches[0].clientX - t.x;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={srcs[i]}
          alt=""
          draggable={false}
          style={{ transformOrigin: origin }}
          onClick={(e) => {
            at(e.clientX, e.clientY, e.currentTarget.parentElement as HTMLElement);
            setZoom((z) => !z);
          }}
          onMouseMove={(e) => zoom && at(e.clientX, e.clientY, e.currentTarget.parentElement as HTMLElement)}
        />
      </div>
      {n > 1 && (
        <>
          <button
            className="lbox__nav is-prev"
            aria-label="Предыдущее фото"
            onClick={(e) => {
              e.stopPropagation();
              go(-1);
            }}
          >
            <IconChevron dir="left" size={30} />
          </button>
          <button
            className="lbox__nav is-next"
            aria-label="Следующее фото"
            onClick={(e) => {
              e.stopPropagation();
              go(1);
            }}
          >
            <IconChevron dir="right" size={30} />
          </button>
          <span className="lbox__count">
            {i + 1} / {n}
          </span>
        </>
      )}
      <span className="lbox__hint">{zoom ? "Нажмите ещё раз, чтобы отдалить" : "Нажмите на фото, чтобы приблизить"}</span>
    </div>,
    document.body,
  );
}
