"use client";

import { useEffect, useState } from "react";
import { loadNews, useNewsVersion, type Post } from "@/lib/news";
import { api } from "@/lib/api";
import { useAccount } from "../RoleProvider";
import { markNewsSeen } from "@/lib/updates";
import AccessModal from "../auth/AccessModal";
import Comments, { AuthorAvatar } from "../comments/Comments";
import AuthorText from "../AuthorText";
import { IconBell, IconChat } from "../Icons";

/*
  Новости автора: лента постов (заголовок, картинка, текст), под каждым — комментарии.
  Гость читает новости и комментарии; писать — после регистрации.
  Подписка на новости — уведомление о каждой новой записи.
*/
const date = (t: number) =>
  new Date(t).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" }).replace(/ г\.$/, "");

export default function News() {
  const { ready, account, notify, setNotify } = useAccount();
  useNewsVersion();
  const posts = ready ? loadNews() : [];
  const [gate, setGate] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  // зашёл в «Новости» — точка «есть новое» на вкладке пропадает
  useEffect(() => {
    if (ready) markNewsSeen();
  }, [ready, posts.length]);

  // переход по ссылке /news/#id — сразу к записи и её комментариям
  useEffect(() => {
    if (!ready) return;
    const go = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (id && posts.some((p) => p.id === id)) {
        setOpen(id);
        setTimeout(() => document.getElementById(`post-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
      }
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const subscribed = !!account && !!notify.news;

  return (
    <div className="container page news">
      <div className="news__head">
        <h1 className="page__title">Новости</h1>
        {ready && (
          <button
            className={`follow news__follow ${subscribed ? "is-on" : ""}`}
            aria-pressed={subscribed}
            onClick={() => (account ? setNotify({ ...notify, news: !notify.news }) : setGate(true))}
          >
            <IconBell size={18} /> {subscribed ? "Вы подписаны на новости" : "Подписаться на новости"}
          </button>
        )}
      </div>
      {subscribed && <p className="news__note">Пришлём уведомление о каждой новой записи. Отписаться можно здесь или в кабинете.</p>}

      {!ready ? (
        <div className="auth__skeleton" aria-hidden />
      ) : posts.length === 0 ? (
        <p className="cab__empty">Новостей пока нет.</p>
      ) : (
        <div className="news__list">
          {posts.map((p) => (
            <PostCard key={p.id} p={p} open={open === p.id} onToggle={() => setOpen(open === p.id ? null : p.id)} />
          ))}
        </div>
      )}
      {gate && <AccessModal initial="register" onClose={() => setGate(false)} />}
    </div>
  );
}

function PostCard({ p, open, onToggle }: { p: Post; open: boolean; onToggle: () => void }) {
  const [count, setCount] = useState(0);
  // сколько комментариев под новостью — с сервера (удалённые и скрытые не считаются)
  useEffect(() => {
    let live = true;
    void api<{ deleted?: boolean; hidden?: boolean }[]>(`comments/?slug=news-${encodeURIComponent(p.id)}`).then((r) => {
      if (live && r.ok && Array.isArray(r.data)) setCount((r.data as { deleted?: boolean; hidden?: boolean }[]).filter((c) => !c.deleted && !c.hidden).length);
    });
    return () => {
      live = false;
    };
  }, [p.id, open]);
  return (
    <article className="post" id={`post-${p.id}`}>
      <header className="post__head">
        <AuthorAvatar size={40} label={false} />
        <div>
          <div className="post__author">
            Паль Городенский <span className="post__badge">Автор</span>
          </div>
          <time className="post__date" dateTime={new Date(p.created).toISOString()}>
            {date(p.created)}
          </time>
        </div>
      </header>
      <h2 className="post__title">{p.title}</h2>
      {p.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="post__img" src={p.image} alt="" />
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
      <button className="post__cmt" onClick={onToggle} aria-expanded={open}>
        <IconChat size={18} /> {open ? "Скрыть комментарии" : count ? `Комментарии (${count})` : "Комментировать"}
      </button>
      {open && (
        <div className="post__comments">
          <Comments slug={`news-${p.id}`} />
        </div>
      )}
    </article>
  );
}
