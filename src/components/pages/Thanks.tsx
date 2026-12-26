"use client";

import Link from "next/link";
import { rememberFeed, useFeedReturn } from "@/lib/feed";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { likeCount, useLikesVersion } from "@/lib/likes";
import type { Helper } from "@/data/pages";
import { siteThanks, useSiteVersion } from "@/lib/site";
import { markThanksSeen } from "@/lib/updates";
import { useAccount, verified } from "../RoleProvider";
import { isMedia, mediaSrc } from "@/lib/store";
import { LikeButton } from "../Likes";
import { IconBell, IconHeart } from "../Icons";
import AccessModal from "../auth/AccessModal";
import Rich from "../Rich";
import Comments from "../comments/Comments";

/* Благодарности — лентой, как новости: карточка (имя, картинка, «Читать», «Комментарии: N», сердечки),
   целиком — на своей странице /thanks/<id>/ с лайками и комментариями. */
export function ThankCard({ h }: { h: Helper }) {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void api<{ deleted?: boolean; hidden?: boolean }[]>(`comments/?slug=thanks-${encodeURIComponent(h.id || "")}`).then((r) => {
      if (live && r.ok && Array.isArray(r.data)) setCount(r.data.filter((c) => !c.deleted && !c.hidden).length);
    });
    return () => {
      live = false;
    };
  }, [h.id]);
  const href = `/thanks/${h.id}/`;
  const likes = likeCount(`thanks-${h.id}`);
  return (
    <article className="ncard ncard--row tcard" data-feed-id={h.id}>
      <Link href={href} className="ncard__pic" onClick={() => rememberFeed("thanks", h.id || "")} tabIndex={-1} aria-hidden>
        {h.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="ncard__img" onLoad={(e) => e.currentTarget.classList.toggle("is-wide", e.currentTarget.naturalWidth / e.currentTarget.naturalHeight > 2.45)} src={isMedia(h.photo) ? mediaSrc(h.photo) : h.photo} alt="" loading="lazy" />
        ) : (
          <span className="ncard__noimg" />
        )}
      </Link>
      <div className="ncard__body">
        <Link href={href} className="ncard__link" onClick={() => rememberFeed("thanks", h.id || "")}>
          <h2 className="ncard__title">{h.name}</h2>
        </Link>
        {h.role && <div className="tcard__role">{h.role}</div>}
        <div className="ncard__foot">
          <Link href={href} className="ncard__read" onClick={() => rememberFeed("thanks", h.id || "")}>
            Читать
          </Link>
          <Link href={`${href}#comments`} className="ncard__meta ncard__cmts" onClick={() => rememberFeed("thanks", h.id || "")}>
            Комментарии: {count ?? "…"}
          </Link>
          <span className="ncard__meta ncard__likes" aria-label={`Лайков: ${likes}`}>
            <IconHeart size={15} /> {likes}
          </span>
        </div>
      </div>
    </article>
  );
}

// «Следить за новыми благодарностями» — как «Следить за новостями»
function FollowThanks() {
  const { ready, account, notify, setNotify } = useAccount();
  const [gate, setGate] = useState(false);
  if (!ready) return null;
  const on = verified(account) && !!notify.thanks;
  return (
    <>
      <button className={`follow news__follow ${on ? "is-on" : ""}`} aria-pressed={on} onClick={() => (verified(account) ? setNotify({ ...notify, thanks: !notify.thanks }) : setGate(true))}>
        <IconBell size={18} /> {on ? "Вы следите за новыми благодарностями" : "Следить за новыми благодарностями"}
      </button>
      {gate && <AccessModal initial="register" onClose={() => setGate(false)} />}
    </>
  );
}

// комментарии под колонкой платников: свёрнуты, открываются по нажатию
function ThankComments({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  // число комментариев; закрыли список — пересчитываем (могли написать новый)
  useEffect(() => {
    if (open) return;
    let live = true;
    void api<{ deleted?: boolean; hidden?: boolean }[]>(`comments/?slug=${encodeURIComponent(slug)}`).then((r) => {
      if (live && r.ok && Array.isArray(r.data)) setCount(r.data.filter((c) => !c.deleted && !c.hidden).length);
    });
    return () => {
      live = false;
    };
  }, [slug, open]);
  return (
    <div className="thank__cmts">
      <div className="thank__cmts-row">
        <LikeButton slug={slug} />
        <button className="thank__cmts-btn" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "Скрыть комментарии" : "Комментарии"}
        </button>
        {!open && count !== null && <span className="thank__cmts-n">{count}</span>}
      </div>
      {open && <Comments slug={slug} bare />}
    </div>
  );
}

/* 🤝 Благодарность платным подписчикам — колонка сбоку, видна всегда (даже пока список пуст).
   Текст пишет автор, ники сайт берёт сам: действующие подписки (и забаненные на время или пожизненно — тоже),
   обновляется раз в минуту. Список прокручивается внутри колонки. */
const PATRONS_TEXT =
  "Автор сердечно благодарит всех за платную подписку. Это помогает полноценно заниматься творчеством, позволяет улучшать качество проектов, а также ускоряет выходы новых произведений.";
export function Patrons({ title, text }: { title: string; text: string }) {
  const [nicks, setNicks] = useState<string[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/stats/patrons/", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => alive && d && Array.isArray(d.nicks) && setNicks(d.nicks.filter((x: unknown) => typeof x === "string")))
        .catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  return (
    <aside className="patronbox" aria-label="Платным подписчикам">
      <div className="patronbox__top">
        <span className="patronbox__ico" aria-hidden>
          🤝
        </span>
        <h2 className="patronbox__title">{title || "Платным подписчикам"}</h2>
      </div>
      <div className="patronbox__text">
        <Rich text={text || PATRONS_TEXT} />
      </div>
      <div className="patronbox__listwrap">
        <div className="patronbox__count">Платные подписчики{nicks ? `: ${nicks.length}` : ""}</div>
        {nicks && nicks.length > 0 ? (
          <ul className="patronbox__list">
            {nicks.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        ) : (
          <p className="patronbox__empty">{nicks ? "Здесь появятся ники платных подписчиков." : "Загрузка…"}</p>
        )}
      </div>
      <ThankComments slug="thanks-patrons" />
    </aside>
  );
}

// «Благодарности» — список ведёт автор в админке («Страницы» → «Благодарности»)
export default function Thanks() {
  useSiteVersion();
  useLikesVersion();
  const { ready } = useAccount();
  const t = siteThanks();
  useFeedReturn("thanks", ready && t.helpers.length > 0);
  // зашёл в «Благодарности» — точка на вкладке пропадает
  useEffect(() => {
    if (ready) markThanksSeen();
  }, [ready, t.helpers.length]);
  const empty = !t.helpers.length;
  return (
    <div className="container page thanks">
      <section className="thanks__hero">
        <IconHeart size={24} />
        <h1 className="thanks__title">Благодарности</h1>
        {t.lead && (
          <div className="thanks__lead">
            <Rich text={t.lead} />
          </div>
        )}
      </section>

      <div className="thanks__cols">
        <div className="thanks__main">
          <div className="thanks__tools">
            <FollowThanks />
          </div>
          {empty && <p className="thanks__empty">Скоро здесь появятся имена людей, которые помогают автору.</p>}
          {t.helpers.length > 0 && (
            <div className="nfeed">
              {t.helpers.filter((h) => h.id).map((h) => (
                <ThankCard key={h.id} h={h} />
              ))}
            </div>
          )}
        </div>
        <Patrons title={t.patronsTitle} text={t.patronsText} />
      </div>
    </div>
  );
}
