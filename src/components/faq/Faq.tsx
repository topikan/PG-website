"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { sitePages, useSiteVersion } from "@/lib/site";
import Rich from "../Rich";

/*
  Вопросы и ответы — меняются в админке («Страницы» → «FAQ»).
  У каждой статьи свой адрес (#audiofilm), на неё ведут ссылки со страниц книг.
*/
export default function Faq() {
  useSiteVersion();
  const items = sitePages().faq;
  const ids = items.map((i) => i.id).join(",");
  // можно открыть сколько угодно вопросов сразу
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (id: string, on: boolean) =>
    setOpen((prev) => {
      if (prev.has(id) === on) return prev;
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  // открыть вопрос из адреса (/faq/#audiofilm)
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      if (h && ids.split(",").includes(h)) {
        toggle(h, true);
        setTimeout(() => document.getElementById(h)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
      }
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [ids]);

  const all = open.size === items.length;

  return (
    <div className="container page">
      <div className="faq__head">
        <h1 className="page__title">Вопросы и ответы</h1>
        <button className="btn btn--ghost btn--sm" onClick={() => setOpen(all ? new Set() : new Set(items.map((i) => i.id)))}>
          {all ? "Свернуть все" : "Раскрыть все"}
        </button>
      </div>
      {/* две колонки: первая половина вопросов слева, вторая справа — при раскрытии вопросы не перескакивают */}
      <div className="faq">
        {[items.slice(0, Math.ceil(items.length / 2)), items.slice(Math.ceil(items.length / 2))].map((col, n) => (
          <div className="faq__col" key={n}>
            {col.map((it) => (
              // ответ раскрывается плавно, ничего вокруг не дёргается
              <div key={it.id} id={it.id} className={`subfaq__item faq__item ${open.has(it.id) ? "is-open" : ""}`}>
                <button
                  type="button"
                  className="faq__q"
                  aria-expanded={open.has(it.id)}
                  aria-controls={`${it.id}-a`}
                  onClick={() => toggle(it.id, !open.has(it.id))}
                >
                  {it.q}
                </button>
                <div className="faq__wrap" id={`${it.id}-a`} role="region" aria-hidden={!open.has(it.id)}>
                  <div className="faq__inner">
                    <div className="faq__a">
                      <Rich text={it.a} />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="faq__more">
        Не нашли ответ? <Link href="/contacts/">Напишите автору</Link>
      </p>
    </div>
  );
}
