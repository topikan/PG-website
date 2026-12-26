"use client";

import Link from "next/link";
import { useAccount, verified } from "../RoleProvider";
import { IconBell } from "../Icons";

// «Следить за книгой» — уведомление о новых главах. Гостю предлагаем зарегистрироваться.
export default function FollowButton({ slug }: { slug: string }) {
  const { ready, account, follows, toggleFollow } = useAccount();
  if (!ready) return <span className="follow follow--ph" aria-hidden />;
  if (!verified(account))
    return (
      <Link href={`/register/?next=${encodeURIComponent(`/book/${slug}/`)}`} className="follow" title={account ? "Нужно подтвердить почту" : "Нужна регистрация"}>
        <IconBell size={18} /> Следить за обновлениями проекта
      </Link>
    );
  const on = follows.includes(slug);
  return (
    <button className={`follow ${on ? "is-on" : ""}`} onClick={() => toggleFollow(slug)} aria-pressed={on}>
      <IconBell size={18} /> {on ? "Вы следите за обновлениями проекта" : "Следить за обновлениями проекта"}
    </button>
  );
}
