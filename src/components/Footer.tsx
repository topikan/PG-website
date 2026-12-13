import Link from "next/link";
import { Fragment } from "react";
import { nav } from "@/data/nav";
import { site } from "@/data/site";
import { IconBoosty, IconTelegram, IconYouTube } from "./Icons";

// Подвал по макету автора: меню по центру с красными разделителями
export default function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <nav className="footer__nav" aria-label="Меню в подвале">
          {nav.map((n, i) => (
            <Fragment key={n.href}>
              {i > 0 && <span className="navbar__sep" aria-hidden />}
              <Link href={n.href}>{n.label}</Link>
            </Fragment>
          ))}
        </nav>
        <div className="footer__bottom">
          <span>© {new Date().getFullYear()} Паль Городенский</span>
          <span className="footer__social">
            <a href="https://youtube.com/@pal_gorodensky" target="_blank" rel="noreferrer" aria-label="YouTube">
              <IconYouTube />
            </a>
            <a href="https://boosty.to/pal_gorodenskij" target="_blank" rel="noreferrer" aria-label="Boosty">
              <IconBoosty />
            </a>
            <a href="#" aria-label="Telegram">
              <IconTelegram />
            </a>
          </span>
          <span className="footer__legal">
            <Link href="/privacy/">Политика конфиденциальности</Link>
            <Link href="/terms/">Пользовательское соглашение</Link>
          </span>
          <span>
            Разработка сайта —{" "}
            <a href={site.devUrl} target="_blank" rel="noreferrer" className="footer__dev">
              {site.devName}
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
