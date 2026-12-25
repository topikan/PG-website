"use client";

import { useEffect, useRef } from "react";

/*
  Адрес без "#…" (просьба 25.12.2026). Ссылки вида /account/#sub, /shop/#print, /faq/#id работают как раньше,
  но сайт, прочитав якорь, сразу убирает его из адресной строки.
  Открытая вкладка запоминается в записи истории браузера — обновление страницы и кнопка "Назад" её сохраняют.
*/
export function clearHash(tab?: string) {
  // без служебных полей Next в state: тогда роутер узнаёт о новом адресе и не вернёт "#" обратно
  const go = () => window.history.replaceState(tab !== undefined ? { pgTab: tab } : null, "", window.location.pathname + window.location.search);
  if (!window.location.hash) return go();
  // страница только открывается — даём роутеру запуститься
  const from = window.location.href;
  for (const ms of [0, 400, 1500]) setTimeout(() => window.location.href === from && go(), ms);
}

/** прочитать якорь (или запомненную вкладку) при открытии и при переходах на этой же странице */
export function useAnchor(on: (id: string) => void, key = "") {
  const cb = useRef(on);
  useEffect(() => {
    cb.current = on;
  });
  useEffect(() => {
    const read = () => {
      let h = "";
      try {
        h = decodeURIComponent(window.location.hash.slice(1));
      } catch {}
      if (!h || h === "donate") return false; // #donate ведёт на страницу доната (ActionButtons)
      clearHash(h);
      cb.current(h);
      return true;
    };
    if (!read()) {
      const t = window.history.state?.pgTab;
      if (typeof t === "string" && t) cb.current(t);
    }
    // ссылка на другую вкладку этой же страницы: переход внутри сайта событие hashchange не вызывает
    const click = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.("a[href*='#']") as HTMLAnchorElement | null;
      if (a && a.pathname === window.location.pathname) setTimeout(read, 60);
    };
    window.addEventListener("hashchange", read);
    document.addEventListener("click", click);
    return () => {
      window.removeEventListener("hashchange", read);
      document.removeEventListener("click", click);
    };
  }, [key]);
}
