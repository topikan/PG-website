"use client";

import { remindDays, useSiteVersion } from "@/lib/site";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { asset } from "@/lib/asset";
import { nav } from "@/data/nav";
import { stats } from "@/data/works";
import Slider from "./Hero";
import { IconClose, IconMenu } from "./Icons";
import { PriceMonth } from "./Price";
import ActionButtons, { daysLeft, daysText } from "./ActionButtons";
import WorksScroll from "./WorksScroll";
import BookFocus from "./BookFocus";
import Roulette from "./Roulette";
import { isLifetime } from "@/data/payment";
import SearchButton from "./Search";
import InstallButton from "./InstallButton";
import BackButton from "./BackButton";
import Avatar from "./account/Avatar";
import { useAccount } from "./RoleProvider";
import { useUpdates } from "@/lib/updates";

// числа без пробелов: 14455, 44565444 — как у автора
const fmt = (n: number) => String(n);
// 1 подписчик, 2 подписчика, 5 подписчиков, 21 подписчик
const plural = (n: number, one: string, few: string, many: string) => {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
};

// Шапка по макету автора: сверху большой логотип и баннер новинок,
// под ними меню по центру. Меню закрепляется при прокрутке (постоянная шапка).
export default function Header() {
  useSiteVersion(); // настройки из админки (срок напоминания и т. п.)
  const pathname = usePathname();
  const { ready, account, role } = useAccount();
  // точка «есть новое» на вкладках: новые книги/главы и новости
  const upd = useUpdates(ready);
  const dot = (href: string) =>
    (href === "/#works" && upd.works.length > 0) || (href === "/news/" && upd.news > 0) || (href === "/thanks/" && upd.thanks > 0) || (href === "/shop/" && upd.shop.length > 0) ? (
      <span className="newdot" title="Есть новое" aria-label="Есть новое" />
    ) : null;
  // ссылка «Админка» видна только тем, кто вошёл в админку
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    try {
      setAdmin(!!localStorage.getItem("pg-admin"));
    } catch {}
  }, [pathname]);
  // счётчики в шапке — настоящие, с сервера
  const [counts, setCounts] = useState(stats);
  // обновляются сами: каждые 15 секунд, пока вкладка открыта, при возврате на вкладку
  // и сразу после своих действий (регистрация, вход, подписка — событие pg-stats)
  useEffect(() => {
    let live = true;
    const load = () => {
      if (document.visibilityState === "hidden") return;
      fetch(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/stats/`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((v) => live && v && Number.isFinite(v.registered) && Number.isFinite(v.subscribers) && setCounts({ registered: v.registered, subscribers: v.subscribers }))
        .catch(() => {});
    };
    load();
    const t = setInterval(load, 15_000);
    document.addEventListener("visibilitychange", load);
    window.addEventListener("pg-stats", load);
    return () => {
      live = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener("pg-stats", load);
    };
  }, []);
  const [open, setOpen] = useState(false);
  const [stuck, setStuck] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // «Произведения» — это главная (каталог), остальные пункты — по адресу раздела
  const isActive = (href: string) =>
    href.startsWith("/#") ? pathname === "/" || pathname?.startsWith("/book") : pathname?.startsWith(href);

  return (
    <>
      <WorksScroll />
      <BookFocus />
      <header className="top top--home container">
        <div className="top__brand">
          <Link href="/" aria-label="На главную">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={asset("/brand/pg-logo-metal.webp")}
              alt="Паль Городенский — писатель-декламатор. Официальный сайт автора"
              className="top__logo"
            />
          </Link>
          <div className="top__stats">
            <span>
              <b>{fmt(counts.registered)}</b> {plural(counts.registered, "зарегистрированный пользователь", "зарегистрированных пользователя", "зарегистрированных пользователей")}
            </span>
            <span className="top__sep" />
            <span>
              <b>{fmt(counts.subscribers)}</b> {plural(counts.subscribers, "платный подписчик", "платных подписчика", "платных подписчиков")}
            </span>
          </div>
          <Roulette />
        </div>

        {/* на телефоне шапка без «Вход/Регистрация» — кнопку иконки ставим отдельно, под счётчиками */}
        <InstallButton className="top__install top__install--m" label="Иконка ПГ на экран телефона" />

        <div className="top__slider">
          <Slider />
        </div>

        <div className="top__auth">
          {admin && (
            <Link href="/admin/" className="top__admin">
              Админка
            </Link>
          )}
          <InstallButton className="top__install" />
          {!ready ? null : account ? (
            <Link href="/account/" className="top__me" aria-label="Личный кабинет">
              <Avatar account={account} sub={role === "subscriber"} size={26} />
              <span className="top__who">
                <span>{account.name}</span>
                {/* сколько осталось платной подписки (просьба автора) */}
                {role === "subscriber" && (
                  <small className={`top__left ${!isLifetime(account.subUntil) && daysLeft(account.subUntil) <= remindDays() ? "is-soon" : ""}`}>
                    {isLifetime(account.subUntil) ? "Подписка навсегда" : `Подписка: осталось ${daysText(daysLeft(account.subUntil))}`}
                  </small>
                )}
              </span>
            </Link>
          ) : (
            <>
              <Link href="/register/">Регистрация</Link>
              <Link href="/login/">Вход</Link>
            </>
          )}
        </div>
      </header>

      <div ref={sentinel} aria-hidden />
      <nav className={`navbar ${stuck ? "is-stuck" : ""}`} aria-label="Основное меню">
        <div className="container navbar__row">
          <div className="navbar__left">
            <BackButton />
            <Link href="/" className="navbar__mark" aria-label="На главную" tabIndex={stuck ? 0 : -1}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={asset("/brand/pg-mark.svg")} alt="ПГ" width={36} height={32} />
            </Link>
          </div>

          <div className="navbar__links">
            {nav.map((n, i) => (
              <Fragment key={n.href}>
                {i > 0 && <span className="navbar__sep" aria-hidden />}
                <Link href={n.href} className={isActive(n.href) ? "is-active" : ""}>
                  {n.label}
                  {dot(n.href)}
                </Link>
              </Fragment>
            ))}
          </div>

          <div className="navbar__tools">
            <ActionButtons />
            <SearchButton />
            <button className="icon-btn navbar__burger" aria-label="Открыть меню" onClick={() => setOpen(true)}>
              <IconMenu size={26} />
              {upd.total > 0 && <span className="newdot newdot--burger" aria-hidden />}
            </button>
          </div>
        </div>
      </nav>

      {/* Мобильное меню-шторка */}
      {/* закрытое меню недоступно с клавиатуры и для экранных читалок (inert) */}
      <div className={`drawer ${open ? "is-open" : ""}`} aria-hidden={!open} inert={!open}>
        <div className="drawer__backdrop" onClick={() => setOpen(false)} />
        {/* нажали любую ссылку в меню — меню закрывается сразу (даже если адрес не меняется: «Произведения» на главной) */}
        <div
          className="drawer__panel"
          role="dialog"
          aria-label="Меню"
          onClickCapture={(e) => {
            if ((e.target as HTMLElement).closest("a[href]")) setOpen(false);
          }}
        >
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
                {dot(n.href)}
              </Link>
            ))}
          </nav>
          <div className="drawer__actions">
            {role !== "subscriber" && (
              <Link href="/subscribe/" className="btn btn--red">
                Подписка — <PriceMonth />
              </Link>
            )}
            {account ? (
              <Link href="/account/" className="btn btn--ghost drawer__me">
                <Avatar account={account} sub={role === "subscriber"} size={26} />
                <span className="top__who">
                  <span>{account.name}</span>
                  {role === "subscriber" && (
                    <small className={`top__left ${!isLifetime(account.subUntil) && daysLeft(account.subUntil) <= remindDays() ? "is-soon" : ""}`}>
                      {isLifetime(account.subUntil) ? "Подписка навсегда" : `Подписка: осталось ${daysText(daysLeft(account.subUntil))}`}
                    </small>
                  )}
                </span>
              </Link>
            ) : (
              <div className="drawer__auth">
                <Link href="/login/" className="btn btn--ghost">
                  Вход
                </Link>
                <Link href="/register/" className="btn btn--ghost">
                  Регистрация
                </Link>
              </div>
            )}
            <InstallButton className="btn btn--ghost" label="Ярлык на экран &quot;Домой&quot;" />
            {/* вход в админку — в самом низу меню, видят только администраторы */}
            {admin && (
              <Link href="/admin/" className="drawer__admin">
                Админка
              </Link>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
