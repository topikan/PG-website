"use client";

import { remindDays, useSiteVersion } from "@/lib/site";
import { useEffect, useState } from "react";
import { isLifetime } from "@/data/payment";
import Donate from "./Donate";
import Modal from "./Modal";
import AccessModal from "./auth/AccessModal";
import { useAccount } from "./RoleProvider";
import { IconGift, IconStar } from "./Icons";

/*
  Две кнопки в закреплённом меню (видны и при прокрутке) — просьба автора, 18.12.2026:
  «Разовый донат» — окно со способами доната (как в «Контактах», без контактов);
  «Платная подписка» → после оформления «Продлить подписку», за 5 дней до конца — мягко мигает.
  Окно доната открывается и по ссылке с #donate (например /faq/#donate) — для ссылок в текстах.
*/
const DAY = 86400000;
export const daysLeft = (until?: number) => (until && until > Date.now() ? Math.ceil((until - Date.now()) / DAY) : 0);
export const daysText = (n: number) => {
  const a = n % 10, b = n % 100;
  return `${n} ${a === 1 && b !== 11 ? "день" : a >= 2 && a <= 4 && (b < 12 || b > 14) ? "дня" : "дней"}`;
};

export default function ActionButtons() {
  useSiteVersion();
  const { ready, account, role } = useAccount();
  const [donate, setDonate] = useState(false);
  const [sub, setSub] = useState(false);

  // #donate в адресе открывает окно доната (и при переходе по ссылке на той же странице)
  useEffect(() => {
    const check = () => {
      if (location.hash === "#donate") {
        setDonate(true);
        history.replaceState(null, "", location.pathname + location.search);
      }
    };
    check();
    window.addEventListener("hashchange", check);
    // ссылка в тексте вида [слова](/#donate) или (/любая-страница/#donate) — окно открывается сразу, без перехода
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank") return;
      const href = a.getAttribute("href") || "";
      if (!/^(\/[^#]*)?#donate$/.test(href)) return;
      e.preventDefault();
      e.stopPropagation();
      setDonate(true);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("hashchange", check);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  // ширина полосы прокрутки: строка кнопок под меню на узком экране — ровно по ширине окна, без сдвига
  useEffect(() => {
    const set = () => {
      const root = document.documentElement;
      root.style.setProperty("--sbw", `${Math.max(0, window.innerWidth - root.clientWidth)}px`);
      // насколько правый край блока кнопок меню не доходит до края окна
      const tools = document.querySelector(".navbar__tools");
      if (tools) root.style.setProperty("--acts-r", `${Math.max(0, root.clientWidth - tools.getBoundingClientRect().right)}px`);
    };
    set();
    window.addEventListener("resize", set);
    return () => window.removeEventListener("resize", set);
  }, []);

  const isSub = role === "subscriber";
  const forever = isSub && isLifetime(account?.subUntil); // подписка навсегда — продлевать нечего
  const left = isSub ? daysLeft(account?.subUntil) : 0;
  const soon = isSub && left <= remindDays();
  const full = isSub ? "Продлить подписку" : "Платная подписка";
  const short = isSub ? "Продлить" : "Подписка";

  return (
    <div className={`acts ${ready ? "" : "is-wait"} ${forever ? "acts--one" : ""}`}>
      <button className="acts__btn acts__btn--donate" onClick={() => setDonate(true)}>
        <IconGift size={16} />
        <span className="acts__full">Разовый донат</span>
        <span className="acts__short">Донат</span>
      </button>
      {!forever && (
      <button
        className={`acts__btn acts__btn--sub ${soon ? "is-blink" : ""}`}
        onClick={() => setSub(true)}
        title={soon ? `Подписка закончится через ${daysText(left)}` : undefined}
      >
        <IconStar size={16} />
        <span className="acts__full">{full}</span>
        <span className="acts__short">{short}</span>
      </button>
      )}

      {donate && (
        <Modal title="Разовый донат" onClose={() => setDonate(false)} className="modal--donate">
          <Donate inModal />
        </Modal>
      )}
      {sub && <AccessModal initial="subscribe" subFirst onClose={() => setSub(false)} />}
    </div>
  );
}
