"use client";

import { useState } from "react";
import AccessModal from "./auth/AccessModal";
import {
  likeCount,
  likeText,
  myLikes,
  toggleLike,
  useLikesVersion,
} from "@/lib/likes";
import { banActive, useAccount, verified } from "./RoleProvider";
import { IconHeart } from "./Icons";

// Метка на обложке в каталоге: сердце и число, снизу (18+ — сверху), в том же стиле
export function LikeMark({ slug }: { slug: string }) {
  const { ready } = useAccount();
  useLikesVersion();
  if (!ready) return null;
  const mine = myLikes();
  const n = likeCount(slug, mine);
  return (
    <span
      className={`coverlike ${mine.includes(slug) ? "is-mine" : ""}`}
      aria-label={`Лайков: ${n}`}
    >
      <IconHeart size={14} /> {likeText(n)}
    </span>
  );
}

// Кнопка на странице книги. Гостю — предложение зарегистрироваться (один лайк на аккаунт).
export function LikeButton({ slug }: { slug: string }) {
  const { ready, account } = useAccount();
  const [gate, setGate] = useState(false);
  useLikesVersion();
  if (!ready) return <span className="like like--ph" aria-hidden />;
  const mine = myLikes();
  const on = mine.includes(slug);
  const n = likeText(likeCount(slug, mine));
  // гость видит число лайков, но поставить не может — окно «Регистрация / Вход»
  if (!verified(account))
    return (
      <>
        <button
          className="like like--guest"
          onClick={() => setGate(true)}
          title="Ставить лайки могут только зарегистрированные пользователи"
          aria-label={`Лайков: ${n}. Ставить лайки могут только зарегистрированные пользователи`}
        >
          <IconHeart size={18} /> <span className="like__n">{n}</span>
        </button>
        {gate && <AccessModal initial="register" onClose={() => setGate(false)} note="Ставить лайки могут только зарегистрированные пользователи. Регистрация бесплатная и займёт минуту." />}
      </>
    );
  // во время бана лайки закрыты: число видно, нажать нельзя
  if (banActive(account))
    return (
      <button
        className={`like like--off ${on ? "is-on" : ""}`}
        onClick={() => alert("Во время бана лайки недоступны. Подробнее — в личном кабинете.")}
        title="Во время бана лайки недоступны"
        aria-label={`Лайков: ${n}. Во время бана лайки недоступны`}
      >
        <IconHeart size={18} /> <span className="like__n">{n}</span>
      </button>
    );
  return (
    <button
      className={`like ${on ? "is-on" : ""}`}
      onClick={async () => {
        const err = await toggleLike(slug);
        if (err) alert(err);
      }}
      aria-pressed={on}
      aria-label={on ? "Убрать лайк" : "Поставить лайк"}
    >
      <IconHeart size={18} /> <span className="like__n">{n}</span>
    </button>
  );
}
