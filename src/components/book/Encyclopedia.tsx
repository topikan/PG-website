"use client";

import Link from "next/link";
import { useState } from "react";
import type { Work } from "@/data/works";
import { canOpen, levelOf, needs } from "@/lib/access";
import { useRole } from "../RoleProvider";
import { IconLock } from "../Icons";

/*
  Энциклопедия (ЕСЗ): список статей по алфавиту — с буквами-разделителями и поиском.
  Порядок — как расставил автор в админке (там же кнопка «по алфавиту»). Каждая статья — своя страница.
*/
const letter = (t: string) => (t.trim()[0] || "#").toUpperCase().replace("Ё", "Е");

export default function Encyclopedia({ work }: { work: Work }) {
  const { role } = useRole();
  const [q, setQ] = useState("");
  const all = (work.chapters || []).filter((c) => !c.soon && c.title.trim());
  const norm = (s: string) => s.toLowerCase().replace(/ё/g, "е");
  const list = q.trim() ? all.filter((c) => norm(c.title).includes(norm(q.trim()))) : all;
  let prev = "";
  return (
    <section className="block esz">
      <div className="block__head esz__head">
        <h2 className="block__title">Статьи</h2>
        {all.length > 8 && <input className="esz__search" type="search" placeholder="Найти статью" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Найти статью" />}
      </div>
      {all.length === 0 ? (
        <p className="eps__empty">Скоро здесь появятся первые статьи.</p>
      ) : list.length === 0 ? (
        <p className="eps__empty">Ничего не нашлось.</p>
      ) : (
        <ul className="esz__list">
          {list.map((c) => {
            const l = letter(c.title);
            const head = !q.trim() && l !== prev ? l : null;
            prev = l;
            const open = canOpen(role, work, c, "text") === "full";
            const need = open ? null : needs(role, levelOf(work, c, "text"));
            return (
              <li key={c.slug} className="esz__li">
                {head && <div className="esz__letter">{head}</div>}
                <Link href={`/book/${work.slug}/a/${c.slug}/`} className={`esz__item ${open ? "" : "is-locked"}`}>
                  <span className="esz__title">{c.title}</span>
                  {!open && (
                    <span className="esz__lock">
                      <IconLock size={14} /> {need === "register" ? (role === "pending" ? "после подтверждения почты" : "после регистрации") : "для подписчиков"}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
