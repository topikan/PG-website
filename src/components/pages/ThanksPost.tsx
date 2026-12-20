"use client";

import Link from "next/link";
import CollapseButton from "../CollapseButton";
import { useEffect } from "react";
import { siteThanks, useSiteVersion } from "@/lib/site";
import { markThanksSeen } from "@/lib/updates";
import { isMedia, mediaSrc } from "@/lib/store";
import { useAccount } from "../RoleProvider";
import Comments from "../comments/Comments";
import { LikeButton } from "../Likes";
import Rich from "../Rich";

// Благодарность целиком: имя, сердечки, картинка, текст и комментарии (писать — только зарегистрированным)
export default function ThanksPost({ id }: { id: string }) {
  useSiteVersion();
  const { ready } = useAccount();
  const h = siteThanks().helpers.find((x) => x.id === id);
  useEffect(() => {
    if (ready) markThanksSeen();
  }, [ready]);
  if (!ready) return <div className="container page"><div className="auth__skeleton" aria-hidden /></div>;
  if (!h)
    return (
      <div className="container page">
        <p className="cab__empty">Такой благодарности нет — возможно, её убрали.</p>
        <Link href="/thanks/" className="btn btn--ghost back-btn">
          ← Все благодарности
        </Link>
      </div>
    );
  return (
    <div className="container page news">
      <nav className="crumbs" aria-label="Навигация">
        <Link href="/thanks/">Благодарности</Link>
        <span>/</span>
        <span>{h.name}</span>
      </nav>
      <article className="post post--full">
        <h1 className="post__title">{h.name}</h1>
        {h.role && <div className="tcard__role">{h.role}</div>}
        <div className="post__likes">
          <LikeButton slug={`thanks-${h.id}`} />
          <CollapseButton feed="thanks" id={h.id || ""} to="/thanks/" />
        </div>
        {h.photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="post__img post__img--full" src={isMedia(h.photo) ? mediaSrc(h.photo) : h.photo} alt="" />
        )}
        {h.text && (
          <div className="post__text">
            <Rich text={h.text} />
          </div>
        )}
      </article>
      <Comments slug={`thanks-${h.id}`} />
      <div className="post__after">
        <Link href="/thanks/" className="btn btn--ghost back-btn">
          ← Все благодарности
        </Link>
      </div>
    </div>
  );
}
