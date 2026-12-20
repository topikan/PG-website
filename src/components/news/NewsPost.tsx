"use client";

import Link from "next/link";
import CollapseButton from "../CollapseButton";
import { useEffect } from "react";
import { loadNews, useNewsVersion } from "@/lib/news";
import { useAccount } from "../RoleProvider";
import { markNewsSeen } from "@/lib/updates";
import Comments, { AuthorAvatar } from "../comments/Comments";
import AuthorText from "../AuthorText";
import { LikeButton } from "../Likes";
import { FollowNews, newsDate } from "./News";

// Новость целиком: заголовок, сердечки под ним, картинка, текст и комментарии
export default function NewsPost({ id }: { id: string }) {
  const { ready } = useAccount();
  useNewsVersion();
  const p = ready ? loadNews().find((x) => x.id === id) : undefined;
  useEffect(() => {
    if (ready) markNewsSeen();
  }, [ready]);
  if (!ready) return <div className="container page"><div className="auth__skeleton" aria-hidden /></div>;
  if (!p)
    return (
      <div className="container page">
        <p className="cab__empty">Такой новости нет — возможно, её убрали.</p>
        <Link href="/news/" className="btn btn--ghost back-btn">
          ← Все новости
        </Link>
      </div>
    );
  return (
    <div className="container page news">
      <nav className="crumbs" aria-label="Навигация">
        <Link href="/news/">Новости</Link>
        <span>/</span>
        <span>{p.title}</span>
      </nav>
      <article className="post post--full">
        <header className="post__head">
          <AuthorAvatar size={40} label={false} />
          <div>
            <div className="post__author">
              Паль Городенский <span className="post__badge">Автор</span>
            </div>
            <time className="post__date" dateTime={new Date(p.created).toISOString()}>
              {newsDate(p.created)}
            </time>
          </div>
        </header>
        <h1 className="post__title">{p.title}</h1>
        <div className="post__likes">
          <LikeButton slug={`news-${p.id}`} />
          <CollapseButton feed="news" id={p.id || ""} to="/news/" />
        </div>
        {p.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="post__img post__img--full" src={p.image} alt="" />
        )}
        <div className="post__text">
          {p.text
            .split(/\n\s*\n/)
            .filter(Boolean)
            .map((para, i) => (
              <p key={i}>
                <AuthorText text={para.trim()} />
              </p>
            ))}
        </div>
      </article>
      <Comments slug={`news-${p.id}`} />
      <div className="post__after">
        <Link href="/news/" className="btn btn--ghost back-btn">
          ← Все новости
        </Link>
        <FollowNews />
      </div>
    </div>
  );
}
