import Link from "next/link";
import { asset } from "@/lib/asset";
import { nav } from "@/data/nav";
import { IconBoosty, IconTelegram, IconYouTube } from "./Icons";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer__row">
        <Link href="/" className="footer__logo" aria-label="На главную">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset("/brand/pg-mark.svg")} alt="ПГ" width={48} height={43} />
        </Link>
        <nav className="footer__nav" aria-label="Меню в подвале">
          {nav.map((n) => (
            <Link key={n.href} href={n.href}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="footer__social">
          <a href="https://youtube.com/@pal_gorodensky" target="_blank" rel="noreferrer" aria-label="YouTube">
            <IconYouTube />
          </a>
          <a href="https://boosty.to/pal_gorodenskij" target="_blank" rel="noreferrer" aria-label="Boosty">
            <IconBoosty />
          </a>
          <a href="#" aria-label="Telegram">
            <IconTelegram />
          </a>
        </div>
      </div>
      <div className="container footer__bottom">
        <span>© {new Date().getFullYear()} Паль Городенский. Все права защищены.</span>
        <span className="footer__legal">
          <Link href="/privacy/">Политика конфиденциальности</Link>
          <Link href="/terms/">Пользовательское соглашение</Link>
        </span>
        <span className="footer__dev">Разработка сайта — Родион Д.</span>
      </div>
    </footer>
  );
}
