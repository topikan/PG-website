"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { IconChevron } from "./Icons";

/*
  «Назад» в меню — особенно нужна, когда сайт открыт ярлыком как приложение:
  там нет кнопки «Назад» браузера. Если человек пришёл сюда с другой страницы сайта —
  возвращаемся туда, иначе — на страницу уровнем выше.
*/
let moves = 0; // сколько переходов внутри сайта сделано с момента открытия

function parentOf(path: string) {
  const parts = path.split("/").filter(Boolean);
  if (parts[0] === "book" && parts.length > 2) return `/book/${parts[1]}/`; // читалка → книга
  if (parts[0] === "book") return "/#works";
  if (parts[0] === "shop" && parts.length > 1) return "/shop/";
  return "/";
}

export default function BackButton() {
  const path = usePathname() || "/";
  const router = useRouter();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    moves++;
  }, [path]);

  if (path === "/") return null;
  return (
    <button
      className="navbar__back"
      aria-label="Назад"
      title="Назад"
      onClick={() => {
        if (moves > 0 && window.history.length > 1) {
          moves = Math.max(0, moves - 2); // назад — тоже переход, его не считаем
          router.back();
        } else router.push(parentOf(path));
      }}
    >
      <IconChevron dir="left" size={20} />
      <span>Назад</span>
    </button>
  );
}
