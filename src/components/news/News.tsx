"use client";

import Link from "next/link";
import { rememberFeed, useFeedReturn } from "@/lib/feed";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { loadNews, useNewsVersion, type Post } from "@/lib/news";
import { api } from "@/lib/api";
import { likeCount, myLikes, useLikesVersion } from "@/lib/likes";
import { useAccount, verified } from "../RoleProvider";
import { markNewsSeen } from "@/lib/updates";
import AccessModal from "../auth/AccessModal";
import { IconBell, IconHeart } from "../Icons";

/*
  Новости: лента карточек — название, картинка, «Читать», «Комментарии: N» и сердечки.
  Целиком новость, комментарии и лайки — на её собственной странице /news/<id>/ (ссылку можно ставить на слайды).
  Порядок — как в админке.
*/
export const newsDate = (t: number) =>
  new Date(t).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" }).replace(/ г\.$/, "");

export function FollowNews() {
  const { ready, account, notify, setNotify } = useAccount();
  const [gate, setGate] = useState(false);
  if (!ready) return null;
  const subscribed = verified(account) && !!notify.news;
  return (
    <>
      <button
        className={`follow news__follow ${subscribed ? "is-on" : ""}`}
        aria-pressed={subscribed}
        onClick={() => (verified(account) ? setNotify({ ...notify, news: !notify.news }) : setGate(true))}
      >
        <IconBell size={18} /> {subscribed ? "Вы следите за новостями" : "Следить за новостями"}
      </button>
      {gate && <AccessModal initial="register" onClose={() => setGate(false)} />}
    </>
  );
}

export default function News() {
  const { ready } = useAccount();
  const router = useRouter();
  useNewsVersion();
  useLikesVersion();
  const posts = ready ? loadNews() : [];
  useFeedReturn("news", ready && posts.length > 0);
  // зашёл в «Новости» — точка «есть новое» на вкладке пропадает
  useEffect(() => {
    if (ready) markNewsSeen();
  }, [ready, posts.length]);
  // старые ссылки вида /news/#id ведут на страницу новости
  useEffect(() => {
    const go = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (/^[A-Za-z0-9_-]{1,40}$/.test(id)) router.replace(`/news/${id}/`);
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [router]);

  return (
    <div className="container page news">
      <div className="news__head">
        <h1 className="page__title">Новости</h1>
        <FollowNews />
      </div>
      {!ready ? (
        <div className="auth__skeleton" aria-hidden />
      ) : posts.length === 0 ? (
        <p className="cab__empty">Новостей пока нет.</p>
      ) : (
        <div className="nfeed">
          {posts.map((p) => (
            <NewsCard key={p.id} p={p} />
          ))}
        </div>
      )}
    </div>
  );
}

function NewsCard({ p }: { p: Post }) {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void api<{ deleted?: boolean; hidden?: boolean }[]>(`comments/?slug=news-${encodeURIComponent(p.id)}`).then((r) => {
      if (live && r.ok && Array.isArray(r.data)) setCount(r.data.filter((c) => !c.deleted && !c.hidden).length);
    });
    return () => {
      live = false;
    };
  }, [p.id]);
  const href = `/news/${p.id}/`;
  const likes = likeCount(`news-${p.id}`, myLikes());
  return (
    <article className="ncard ncard--row" data-feed-id={p.id}>
      <Link href={href} className="ncard__pic" onClick={() => rememberFeed("news", p.id)} tabIndex={-1} aria-hidden>
        {p.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="ncard__img" onLoad={(e) => e.currentTarget.classList.toggle("is-wide", e.currentTarget.naturalWidth / e.currentTarget.naturalHeight > 2.45)} src={p.image} alt="" loading="lazy" />
        ) : (
          <span className="ncard__noimg" />
        )}
      </Link>
      <div className="ncard__body">
        <Link href={href} className="ncard__link" onClick={() => rememberFeed("news", p.id)}>
          <h2 className="ncard__title">{p.title}</h2>
        </Link>
        <div className="ncard__foot">
          <Link href={href} className="ncard__read" onClick={() => rememberFeed("news", p.id)}>
            Читать
          </Link>
          <Link href={`${href}#comments`} className="ncard__meta ncard__cmts" onClick={() => rememberFeed("news", p.id)}>
            Комментарии: {count ?? "…"}
          </Link>
          <span className="ncard__meta ncard__likes" aria-label={`Лайков: ${likes}`}>
            <IconHeart size={15} /> {likes}
          </span>
          <time className="ncard__date" dateTime={new Date(p.created).toISOString()}>
            {newsDate(p.created)}
          </time>
        </div>
      </div>
    </article>
  );
}
