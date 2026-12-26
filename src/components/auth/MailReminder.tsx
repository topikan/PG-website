"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAccount } from "../RoleProvider";
import { ConfirmCode } from "./AuthForms";

const KEEP = 7 * 86400000; // столько живёт аккаунт с неподтверждённой почтой (см. cleanupUnconfirmed)
const day = (t: number) => new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "Europe/Moscow" }).format(new Date(t));

// Полоска под меню на всех страницах: вошёл, но почту не подтвердил. Пропадает сама после подтверждения.
export default function MailReminder() {
  const { ready, account } = useAccount();
  const path = usePathname() || "";
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  if (!ready || !account || account.via !== "email" || account.emailConfirmed !== false) return null;
  // там уже есть своя плашка или форма с кодом
  if (/^\/(account|register|login|confirm|reset|admin)(\/|$)/.test(path)) return null;

  return (
    <div className="remind remind--mail" role="status">
      <div className="container remind__row">
        <span>
          Подтвердите почту {account.email}. До этого у вас доступ гостя, а {day(account.created + KEEP)} аккаунт удалится. Код в письме от сайта, проверьте и папку &quot;Спам&quot;.
        </span>
        <button className="btn btn--red btn--sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Свернуть" : "Ввести код"}
        </button>
      </div>
      {open && (
        <div className="container remind__code">
          <ConfirmCode compact />
          <p className="auth__muted">
            Ошиблись в адресе? <Link href="/account/#profile">Сменить почту</Link>
          </p>
        </div>
      )}
    </div>
  );
}
