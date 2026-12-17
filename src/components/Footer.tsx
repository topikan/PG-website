"use client";

import Link from "next/link";
import { Fragment } from "react";
import { nav } from "@/data/nav";
import { site } from "@/data/site";
import { footerLinks, useSiteVersion } from "@/lib/site";
import { LinkIco } from "./Icons";

// Подвал по макету автора: меню по центру с красными разделителями
export default function Footer() {
  useSiteVersion();
  const social = footerLinks();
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
          {/* ссылки, отмеченные в админке «показывать в подвале» */}
          {social.length > 0 && (
            <span className="footer__social">
              {social.map((p) => (
                <a key={p.id} href={p.href} target="_blank" rel="noopener noreferrer" aria-label={p.name || p.handle}>
                  <LinkIco icon={p.icon} />
                </a>
              ))}
            </span>
          )}
          <span className="footer__legal">
            <Link href="/contacts/#donate">Поддержать автора</Link>
            <Link href="/privacy/">Политика конфиденциальности</Link>
            <Link href="/terms/">Пользовательское соглашение</Link>
          </span>
          <a href={site.devUrl} target="_blank" rel="noopener noreferrer" className="rodion" aria-label="Разработка сайта — RodiON">
            <span className="rodion__by">Разработка сайта</span>
            <span className="rodion__mark">
              <svg className="rodion__cube" viewBox="0 0 24 24" aria-hidden>
                <path d="M12 2 21 7v10l-9 5-9-5V7l9-5Z" />
                <path d="M3 7l9 5 9-5M12 12v10" />
              </svg>
              <span className="rodion__word">
                Rodi<b>ON</b>
              </span>
            </span>
          </a>
        </div>
      </div>
    </footer>
  );
}
