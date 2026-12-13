"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { asset } from "@/lib/asset";
import { IconClose, IconInstall, IconMenu, IconSearch } from "./Icons";
import { nav } from "@/data/nav";


export default function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
  }, [open]);

  const isActive = (href: string) => pathname?.startsWith(href);

  return (
    <header className="header">
      <div className="container header__row">
        <Link href="/" className="header__logo" aria-label="На главную">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset("/brand/pg-mark.svg")} alt="ПГ" width={44} height={40} />
        </Link>

        <nav className="header__nav" aria-label="Основное меню">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className={isActive(n.href) ? "is-active" : ""}>
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="header__actions">
          <button className="icon-btn" aria-label="Поиск" title="Поиск">
            <IconSearch />
          </button>
          <button className="icon-btn hide-sm" aria-label="Установить на рабочий стол" title="Установить на рабочий стол">
            <IconInstall />
          </button>
          <Link href="/login/" className="header__link hide-sm">
            Вход
          </Link>
          <Link href="/register/" className="header__link hide-sm">
            Регистрация
          </Link>
          <Link href="/subscribe/" className="btn btn--outline btn--sm hide-sm">
            Подписка
          </Link>
          <button className="icon-btn show-sm" aria-label="Открыть меню" onClick={() => setOpen(true)}>
            <IconMenu size={26} />
          </button>
        </div>
      </div>

      {/* Мобильное меню-шторка */}
      <div className={`drawer ${open ? "is-open" : ""}`} aria-hidden={!open}>
        <div className="drawer__backdrop" onClick={() => setOpen(false)} />
        <div className="drawer__panel" role="dialog" aria-label="Меню">
          <div className="drawer__top">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={asset("/brand/pg-mark.svg")} alt="ПГ" width={40} height={36} />
            <button className="icon-btn" aria-label="Закрыть меню" onClick={() => setOpen(false)}>
              <IconClose size={26} />
            </button>
          </div>
          <nav className="drawer__nav">
            <Link href="/">Главная</Link>
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className={isActive(n.href) ? "is-active" : ""}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="drawer__actions">
            <Link href="/subscribe/" className="btn btn--red">
              Подписка — 300 ₽/мес
            </Link>
            <div className="drawer__auth">
              <Link href="/login/" className="btn btn--ghost">
                Вход
              </Link>
              <Link href="/register/" className="btn btn--ghost">
                Регистрация
              </Link>
            </div>
            <button className="btn btn--ghost">
              <IconInstall size={18} /> Добавить на экран «Домой»
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
