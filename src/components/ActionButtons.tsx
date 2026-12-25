"use client";

import { remindDays, useSiteVersion } from "@/lib/site";
import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { isLifetime } from "@/data/payment";
import { useAccount } from "./RoleProvider";
import { IconGift, IconStar } from "./Icons";

/*
  Две кнопки в закреплённом меню (видны и при прокрутке) — просьба автора, 18.12.2026:
  «Разовый донат» — страница /donate/ со способами доната;
  «Платная подписка» — страница /subscribe/; после оформления «Продлить подписку», за 5 дней до конца — мягко мигает.
  Ссылки с #donate в текстах автора (например /faq/#donate) тоже ведут на страницу доната.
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
  const router = useRouter();
  const path = usePathname();

  // ссылки в текстах вида [слова](/#donate) или (/любая-страница/#donate) ведут на страницу доната
  useEffect(() => {
    const check = () => location.hash === "#donate" && router.replace("/donate/");
    check();
    window.addEventListener("hashchange", check);
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank") return;
      if (!/^(\/[^#]*)?#donate$/.test(a.getAttribute("href") || "")) return;
      e.preventDefault();
      e.stopPropagation();
      router.push("/donate/");
    };
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("hashchange", check);
      document.removeEventListener("click", onClick, true);
    };
  }, [router]);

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
      <Link href="/donate/" className={`acts__btn acts__btn--donate ${path?.startsWith("/donate") ? "is-here" : ""}`}>
        <IconGift size={16} />
        <span className="acts__full">Разовый донат</span>
        <span className="acts__short">Донат</span>
      </Link>
      {!forever && (
      <Link
        href="/subscribe/"
        className={`acts__btn acts__btn--sub ${soon ? "is-blink" : ""}`}
        title={soon ? `Подписка закончится через ${daysText(left)}` : undefined}
      >
        <IconStar size={16} />
        <span className="acts__full">{full}</span>
        <span className="acts__short">{short}</span>
      </Link>
      )}

    </div>
  );
}
