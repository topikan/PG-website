"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { IconClose } from "./Icons";

// Простое окно поверх сайта (выносится в body, чтобы не прятаться под шапкой)
export default function Modal({
  title,
  onClose,
  children,
  closable = true,
  className = "",
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  closable?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  // onClose и closable — через ref: родитель перерисовывается (шапка обновляет счётчики раз в 15 с),
  // и окно не должно от этого заново ставить фокус на крестик и прыгать наверх
  const closeRef = useRef(onClose);
  const closableRef = useRef(closable);
  useEffect(() => {
    closeRef.current = onClose;
    closableRef.current = closable;
  });
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && closableRef.current) closeRef.current();
      // фокус не уходит за пределы окна
      if (e.key === "Tab" && box.current) {
        const f = box.current.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea");
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus());
        else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    (box.current?.querySelector<HTMLElement>("[data-autofocus]") || box.current?.querySelector<HTMLElement>("button, a[href], input"))?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus?.();
    };
  }, []); // только при открытии окна

  return createPortal(
    <div className={`modal ${className}`} onMouseDown={(e) => closable && e.target === e.currentTarget && onClose()}>
      <div className="modal__box" role="dialog" aria-modal="true" aria-label={title} ref={box}>
        <div className="modal__head">
          <h2>{title}</h2>
          {closable && (
            <button className="icon-btn" aria-label="Закрыть" onClick={onClose}>
              <IconClose size={22} />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
