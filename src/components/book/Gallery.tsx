"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { photoUrls, type PhotoItem } from "@/lib/media";
import { IconChevron, IconClose } from "../Icons";

/*
  Фото к главе или записи (бонус для просмотра): сетка миниатюр, по нажатию — фото на весь экран
  с листанием (стрелки, свайп, клавиши ← →). Ссылки временные, дает их сервер только тем, кому запись открыта.
  Если фото одно, окна с миниатюрами нет — сразу само фото (count — сколько фото ждать, пока они грузятся).
  Сохранить картинку правой кнопкой или перетаскиванием нельзя.
*/
export default function Gallery({ work, ch, title, onClose, before, after, graphic = false, count = 0 }: { graphic?: boolean; count?: number; work: string; ch: string; title: string; onClose: () => void; before?: React.ReactNode; after?: React.ReactNode }) {
  const [items, setItems] = useState<PhotoItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [i, setI] = useState<number | null>(null); // открытое на весь экран фото
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const last = useRef(0);
  const load = useCallback(async () => {
    // ссылки истекли (окно открыто дольше 15 минут) — берём новые, но не чаще раза в 30 секунд
    if (Date.now() - last.current < 30000) return;
    last.current = Date.now();
    const r = await photoUrls(work, ch, graphic);
    if (r === null) setFailed(true);
    else setItems(r);
  }, [work, ch, graphic]);
  useEffect(() => {
    void load();
  }, [load]);

  const n = items?.length || 0;
  const one = !before && !after && !failed && (items ? n === 1 : count === 1);
  const view = one ? 0 : i;
  const back = useCallback(() => (one ? onClose() : setI(null)), [one, onClose]);
  const go = useCallback((d: number) => setI((x) => (x === null || !n ? x : (x + d + n) % n)), [n]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        if (view !== null) back();
        else onClose();
      }
      if (view !== null && e.key === "ArrowRight") go(1);
      if (view !== null && e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [view, back, go, onClose]);

  const block = (e: React.SyntheticEvent) => e.preventDefault();

  return createPortal(
    <div className={`gal ${graphic ? "gal--graphic" : ""}`} role="dialog" aria-modal="true" aria-label={title} onClick={onClose} onContextMenu={block}>
      {!one && <div className="gal__box" onClick={(e) => e.stopPropagation()}>
        <div className="gal__head">
          <div className="gal__title">{title}</div>
          <button className="gal__x" onClick={onClose} aria-label="Закрыть фото" autoFocus>
            <IconClose size={20} />
          </button>
        </div>
        {before}
        {failed ? (
          <p className="gal__msg">Не получилось загрузить фото. Обновите страницу и попробуйте ещё раз.</p>
        ) : !items ? (
          <p className="gal__msg">Загружаем…</p>
        ) : !n ? (
          before || after ? null : <p className="gal__msg">Иллюстраций пока нет.</p>
        ) : (
          <div className="gal__grid">
            {items.map((p, k) => (
              <button key={k} className="gal__thumb" onClick={() => setI(k)} aria-label={`Иллюстрация ${k + 1} из ${n}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.thumb} alt="" loading="lazy" draggable={false} onDragStart={block} onError={() => void load()} />
              </button>
            ))}
          </div>
        )}
        {after}
      </div>}

      {one && !items && <p className="gal__msg gal__msg--view">Загружаем…</p>}
      {view !== null && items?.[view] && (
        <div
          className="gal__view"
          onClick={(e) => {
            e.stopPropagation();
            back();
          }}
          onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
          onPointerUp={(e) => {
            const s = swipe.current;
            swipe.current = null;
            if (!s) return;
            const dx = e.clientX - s.x;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - s.y)) {
              e.stopPropagation();
              go(dx < 0 ? 1 : -1);
            }
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={view}
            src={items[view].full}
            alt={one ? title : `Фото ${view + 1} из ${n}`}
            draggable={false}
            onDragStart={block}
            onClick={(e) => e.stopPropagation()}
            onError={() => void load()}
          />
          {n > 1 && (
            <div className="gal__count">
              {view + 1} / {n}
            </div>
          )}
          <button
            className="gal__x gal__x--view"
            onClick={(e) => {
              e.stopPropagation();
              back();
            }}
            autoFocus
            aria-label={one ? "Закрыть фото" : "Назад к фото"}
          >
            <IconClose size={22} />
          </button>
          {n > 1 && (
            <>
              <button
                className="gal__nav gal__nav--prev"
                onClick={(e) => {
                  e.stopPropagation();
                  go(-1);
                }}
                aria-label="Предыдущее фото"
              >
                <IconChevron dir="left" size={30} />
              </button>
              <button
                className="gal__nav gal__nav--next"
                onClick={(e) => {
                  e.stopPropagation();
                  go(1);
                }}
                aria-label="Следующее фото"
              >
                <IconChevron size={30} />
              </button>
            </>
          )}
        </div>
      )}
    </div>,
    document.body,
  );
}
