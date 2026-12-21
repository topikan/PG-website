"use client";

import { useLayoutEffect, useEffect } from "react";
import { usePathname } from "next/navigation";

/*
  Телефон: страница произведения открывается сразу с самим произведением, а не с логотипом и баннером наверху
  (просьба автора 21.12.2026). Прокручиваем так, чтобы меню оказалось вверху экрана, а под ним — книга.
  Не трогаем: переход "Назад"/"Вперёд" (браузер сам вернёт, где было), ссылки с якорем (#comments и т. п.), ПК.
*/
let popped = false;

export default function BookFocus() {
  const pathname = usePathname();

  useEffect(() => {
    const onPop = () => {
      popped = true;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useLayoutEffect(() => {
    const wasPop = popped;
    popped = false;
    if (wasPop || !/^\/book\/[^/]+\/?$/.test(pathname || "")) return;
    if (location.hash) return;
    const mobile = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 900;
    if (!mobile) return;
    const go = () => {
      const bar = document.querySelector(".navbar") as HTMLElement | null;
      if (!bar) return;
      // где меню стоит в документе: сразу под шапкой с логотипом и баннером (у закреплённого меню свой rect не годится)
      const prev = bar.previousElementSibling as HTMLElement | null;
      const top = prev ? Math.round(prev.getBoundingClientRect().bottom + window.scrollY) : 0;
      if (top > 0 && window.scrollY < top) window.scrollTo({ top, behavior: "instant" as ScrollBehavior });
    };
    go();
    // Next.js после перехода сам прокручивает страницу — повторяем после него
    const r1 = requestAnimationFrame(() => {
      go();
      requestAnimationFrame(go);
    });
    const t = setTimeout(go, 120);
    return () => {
      cancelAnimationFrame(r1);
      clearTimeout(t);
    };
  }, [pathname]);

  return null;
}
