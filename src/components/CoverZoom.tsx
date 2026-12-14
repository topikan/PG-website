"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Work } from "@/data/works";
import { AdultMark, Cover } from "./WorkCard";
import { IconClose } from "./Icons";

// Обложка, которая по нажатию открывается во весь экран (окно выносится в body, поверх всего сайта)
export default function CoverZoom({ work }: { work: Work }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <button className="zoom-btn" onClick={() => setOpen(true)} aria-label="Открыть обложку">
        <Cover work={work} />
        <AdultMark work={work} />
      </button>
      {open &&
        createPortal(
        <div className="lightbox" role="dialog" aria-label={`Обложка: ${work.title}`} onClick={() => setOpen(false)}>
          <button className="icon-btn lightbox__close" aria-label="Закрыть" onClick={() => setOpen(false)} autoFocus>
            <IconClose size={28} />
          </button>
          <div className="lightbox__img">
            <Cover work={work} large />
          </div>
        </div>,
          document.body,
        )}
    </>
  );
}
