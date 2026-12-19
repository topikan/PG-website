"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAccount } from "../RoleProvider";
import { IconClose } from "../Icons";
import { daysWord } from "@/lib/site";

const DAY = 86400000;

// Полоска под меню: подписка скоро закончится / закончилась / оплата отклонена.
// Можно скрыть до завтра.
export default function SubReminder() {
  const { ready, account, payments, notify } = useAccount();
  const path = usePathname();
  const [hidden, setHidden] = useState(true);
  const today = new Date().toDateString();

  useEffect(() => {
    try {
      setHidden(localStorage.getItem("pg-remind-hide") === today);
    } catch {
      setHidden(false);
    }
  }, [today]);

  if (!ready || !account || hidden || path?.startsWith("/subscribe")) return null;

  // последняя проверенная оплата отклонена (и это было недавно)
  const last = payments.filter((p) => p.decided).sort((a, b) => b.decided! - a.decided!)[0];
  const rejected = last?.status === "rejected" && Date.now() - last.decided! < 7 * DAY;
  const left = account.subUntil ? Math.ceil((account.subUntil - Date.now()) / DAY) : null;
  let text: string | null = null;
  if (rejected) text = "Оплата не подтверждена: перевод не найден. Посмотрите подробности в кабинете.";
  else if (notify.subEnd && left !== null && left > 0 && left <= 3)
    text = `Подписка закончится через ${daysWord(left)}. Продлите, чтобы не потерять доступ.`;
  else if (left !== null && left <= 0 && left > -14) text = "Подписка закончилась. Продлите, чтобы снова открыть всё.";
  if (!text) return null;

  return (
    <div className="remind" role="status">
      <div className="container remind__row">
        <span>{text}</span>
        <Link href={rejected ? "/account/#sub" : "/subscribe/"} className="btn btn--red btn--sm">
          {rejected ? "Подробнее" : "Продлить"}
        </Link>
        <button
          className="icon-btn remind__close"
          aria-label="Скрыть до завтра"
          title="Скрыть до завтра"
          onClick={() => {
            setHidden(true);
            try {
              localStorage.setItem("pg-remind-hide", today);
            } catch {}
          }}
        >
          <IconClose size={18} />
        </button>
      </div>
    </div>
  );
}
