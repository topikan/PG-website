"use client";

import { useEffect } from "react";

/*
  Защита контента в браузере: нельзя сохранить картинку правой кнопкой или перетаскиванием,
  скопировать текст книги, распечатать страницу, нажать Ctrl+S / Ctrl+P / Ctrl+U.
  Полная защита — на сервере: аудио и текст отдаются только тем, у кого есть доступ,
  по временным ссылкам, без прямых адресов файлов. В браузере можно лишь сильно усложнить копирование.
*/
const editable = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el?.closest?.("input, textarea, select, [contenteditable='true'], .guard-off");
};

export default function ContentGuard() {
  useEffect(() => {
    const onMenu = (e: MouseEvent) => {
      if (!editable(e.target)) e.preventDefault();
    };
    const onDrag = (e: DragEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "IMG" || el.tagName === "VIDEO" || el.tagName === "AUDIO" || el.closest?.("a img"))) e.preventDefault();
    };
    const onCopy = (e: ClipboardEvent) => {
      if (editable(e.target) || editable(document.activeElement)) return;
      e.preventDefault();
      e.clipboardData?.setData("text/plain", "Текст защищён. Читайте на сайте автора.");
    };
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      // сохранить, печать, исходный код страницы
      if (mod && ["s", "p", "u", "ы", "з", "г"].includes(k)) e.preventDefault();
      if (mod && e.shiftKey && ["s"].includes(k)) e.preventDefault();
    };
    document.addEventListener("contextmenu", onMenu);
    document.addEventListener("dragstart", onDrag);
    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCopy);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("contextmenu", onMenu);
      document.removeEventListener("dragstart", onDrag);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCopy);
      document.removeEventListener("keydown", onKey, true);
    };
  }, []);
  return null;
}
