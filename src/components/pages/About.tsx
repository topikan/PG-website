"use client";

import Link from "next/link";
import { asset } from "@/lib/asset";
import { catalog, useCatalogVersion } from "@/lib/catalog";
import { socials } from "@/data/social";
import { useAccount } from "../RoleProvider";
import { Cover } from "../WorkCard";
import { IconHeadphones } from "../Icons";

/*
  «Обо мне». Текст — шаблон, собран из открытых источников (описания на Boosty, страницы книг).
  Автор заменит своим — на странице это помечено.
*/
export default function About() {
  const { ready } = useAccount();
  useCatalogVersion(ready);
  const works = catalog();
  return (
    <div className="container page about">
      <p className="tpl-note">Текст-шаблон: автор заменит его своим.</p>
      <section className="about__hero">
        <div className="about__photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset("/brand/author.webp")} alt="Паль Городенский" draggable={false} />
        </div>
        <div className="about__intro">
          <div className="about__kicker">Писатель-декламатор</div>
          <h1 className="about__name">Паль Городенский</h1>
          <p className="about__lead">
            Пишу книги и сам их озвучиваю. Мои истории — о том, что остаётся от человека, когда рушится привычный мир:
            постапокалипсис, антиутопия, мистика, фэнтези.
          </p>
          <div className="about__facts">
            <span>
              <b>{works.length}</b> произведений на сайте
            </span>
            <span>
              <b>2011</b> — родился «Город»
            </span>
            <span>
              <b>1</b> голос, десятки персонажей
            </span>
          </div>
        </div>
      </section>

      <section className="about__grid">
        <article className="about__card">
          <h2>Аудиофильмы</h2>
          <p>
            Я называю свои работы аудиофильмами: один рассказчик, все голоса, саундтрек и звуковые эффекты. Это кино
            без картинки — слушать лучше в наушниках.
          </p>
          <Link href="/faq/#audiofilm" className="rich-link">
            Что такое аудиофильм
          </Link>
        </article>
        <article className="about__card">
          <h2>Только свои книги</h2>
          <p>
            Все произведения на сайте написаны мной. Заказы на озвучку не беру — всё время и силы уходят на собственные
            миры и героев.
          </p>
        </article>
        <article className="about__card">
          <h2>Мастерская</h2>
          <p>
            Пишу, записываю и свожу звук в своей мастерской. Иногда помогает семья — даже дочка однажды озвучивала
            эпизод «Города».
          </p>
        </article>
      </section>

      <section className="block">
        <div className="block__head">
          <h2 className="block__title">Мои произведения</h2>
          <Link href="/#works" className="btn btn--ghost btn--sm">
            Все произведения
          </Link>
        </div>
        <div className="about__works">
          {works.slice(0, 8).map((w) => (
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

      <section className="block">
        <div className="block__head">
          <h2 className="block__title">Где ещё меня найти</h2>
        </div>
        <div className="socials">
          {socials.map((s) => (
            <a key={s.id} href={s.href} target="_blank" rel="noopener noreferrer" className={`social social--${s.id}`}>
              <span className="social__name">{s.name}</span>
              <span className="social__handle">{s.handle}</span>
              <span className="social__text">{s.text}</span>
            </a>
          ))}
        </div>
      </section>

      <div className="about__cta">
        <IconHeadphones size={22} />
        <span>Начните с первой главы — она открыта всем.</span>
        <Link href="/#works" className="btn btn--red">
          Слушать
        </Link>
      </div>
    </div>
  );
}
