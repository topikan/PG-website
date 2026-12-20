"use client";

import Link from "next/link";
import { asset } from "@/lib/asset";
import { catalog, useCatalogVersion } from "@/lib/catalog";
import { siteLinks, sitePages, useSiteVersion } from "@/lib/site";
import { isMedia, mediaSrc } from "@/lib/store";
import { useAccount } from "../RoleProvider";
import Rich from "../Rich";
import { Cover } from "../WorkCard";
import { IconHeadphones } from "../Icons";

// «Обо мне» — текст автора; меняется в админке («Страницы» → «Обо мне»)
export default function About() {
  const { ready } = useAccount();
  useCatalogVersion(ready);
  useSiteVersion();
  const works = catalog();
  const a = sitePages().about;
  const channels = siteLinks().channels;
  return (
    <div className="container page about">
      <section className={`about__hero ${a.photo ? "" : "about__hero--nophoto"}`}>
        {a.photo && (
          <div className="about__photo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={isMedia(a.photo) ? mediaSrc(a.photo) : asset(a.photo)} alt={a.title} draggable={false} />
          </div>
        )}
        <div className="about__intro">
          {a.title && <h1 className="about__name">{a.title}</h1>}
          <div className="about__lead">
            <Rich text={a.lead} />
          </div>
        </div>
      </section>

      <div className="about__text">
        {a.sections.map((sec, i) => (
          <section key={i} className={`about__sec ${sec.accent ? "about__sec--rules" : ""}`}>
            {sec.h && <h2>{sec.h}</h2>}
            <Rich text={sec.body} />
            {i === 1 && a.tip && (
              <p className="about__tip">
                <IconHeadphones size={18} />
                <span>{a.tip}</span>
              </p>
            )}
          </section>
        ))}
        {a.sections.length < 2 && a.tip && (
          <p className="about__tip">
            <IconHeadphones size={18} />
                <span>{a.tip}</span>
          </p>
        )}
      </div>

      {a.bye && <p className="about__bye">{a.bye}</p>}

      <section className="block">
        <div className="block__head">
          <h2 className="block__title">Мои произведения</h2>
          <Link href="/#works" className="btn btn--ghost btn--sm">
            Все произведения
          </Link>
        </div>
        <div className="about__works">
          {works.filter((w) => w.cover).slice(0, 8).map((w) => (
            <Link key={w.slug} href={`/book/${w.slug}/`} className="about__work">
              <span className="about__wcover">
                <Cover work={w} />
              </span>
              <span className="about__wname">
                {w.title}
                {w.part && <small>{w.part}</small>}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {channels.length > 0 && (
        <section className="block">
          <div className="block__head">
            <h2 className="block__title">{a.channelsTitle || "Где ещё меня найти"}</h2>
          </div>
          <div className="socials">
            {channels.map((s) => (
              <a key={s.id} href={s.href} target="_blank" rel="noopener noreferrer" className={`social social--${s.icon}`}>
                <span className="social__name">{s.name}</span>
                {s.handle && <span className="social__handle">{s.handle}</span>}
                {s.text && <span className="social__text">{s.text}</span>}
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
