"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { chName } from "@/data/works";
import { catalog } from "@/lib/catalog";
import { loadNews } from "@/lib/news";
import { asset, coverSrc } from "@/lib/asset";
import { useAccount } from "./RoleProvider";
import Modal from "./Modal";
import { IconSearch } from "./Icons";

// Поиск по сайту: произведения, главы, новости, разделы. Всё ищется прямо в браузере.
type Hit = { href: string; title: string; sub?: string; kind: string; cover?: string; score: number };

const norm = (s: string) => s.toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();

const pages = [
  { href: "/about/", title: "Обо мне", words: "автор биография о себе" },
  { href: "/news/", title: "Новости", words: "новости анонсы" },
  { href: "/faq/", title: "FAQ — вопросы и ответы", words: "вопросы помощь подписка оплата аудиофильм" },
  { href: "/subscribe/", title: "Платная подписка", words: "подписка оплата цена купить доступ" },
  { href: "/shop/", title: "Магазин", words: "магазин бумажные книги мерч заказать" },
  { href: "/contacts/", title: "Контакты", words: "контакты связь почта telegram донат" },
  { href: "/thanks/", title: "Благодарности", words: "спасибо благодарности подписчики" },
  { href: "/account/", title: "Личный кабинет", words: "кабинет профиль аккаунт" },
];

export default function SearchButton() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button className="icon-btn" aria-label="Поиск" title="Поиск" onClick={() => setOpen(true)}>
        <IconSearch />
      </button>
      {open && <SearchModal onClose={close} />}
    </>
  );
}

function SearchModal({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState("");
  const { adult } = useAccount();
  const hits = useMemo(() => {
    const n = norm(q);
    if (n.length < 2) return [];
    const words = n.split(" ");
    const has = (s: string) => words.every((w) => s.includes(w));
    const out: Hit[] = [];
    for (const w of catalog()) {
      if (adult === "hide" && w.adult) continue;
      const name = `${w.title}${w.part ? `. ${w.part}` : ""}`;
      const t = norm(name);
      // имя самого автора есть у всех книг — по нему не ищем, только по соавторам
      const head = norm(`${name} ${w.series || ""} ${(w.authors || "").replace(/Паль Городенский,?/g, "")}`);
      const body = norm(`${w.short} ${w.annotation || ""} ${(w.about || []).join(" ")}`);
      if (has(t)) out.push({ href: `/book/${w.slug}/`, title: name, sub: w.short, kind: "Произведение", cover: w.cover, score: t.startsWith(words[0]) ? 5 : 4 });
      else if (has(head)) out.push({ href: `/book/${w.slug}/`, title: name, sub: w.short, kind: "Произведение", cover: w.cover, score: 3 });
      else if (has(body)) out.push({ href: `/book/${w.slug}/`, title: name, sub: w.short, kind: "Произведение", cover: w.cover, score: 2 });
      for (const c of w.chapters || [])
        if (has(norm(chName(c))))
          out.push({ href: `/book/${w.slug}/read/?ch=${c.slug}`, title: chName(c), sub: name, kind: "Глава", cover: w.cover, score: 1.5 });
    }
    for (const p of loadNews())
      if (has(norm(`${p.title} ${p.text}`))) out.push({ href: `/news/${p.id}/`, title: p.title, sub: new Date(p.created).toLocaleDateString("ru-RU"), kind: "Новость", score: 1 });
    for (const p of pages) if (has(norm(`${p.title} ${p.words}`))) out.push({ href: p.href, title: p.title, kind: "Раздел", score: 0.5 });
    return out.sort((a, b) => b.score - a.score).slice(0, 30);
  }, [q, adult]);

  return (
    <Modal title="Поиск по сайту" onClose={onClose} className="search">
      <label className="search__field">
        <IconSearch size={20} />
        <input
          data-autofocus
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value.slice(0, 80))}
          placeholder="Название книги, главы или новости"
          aria-label="Что ищем"
          enterKeyHint="search"
        />
      </label>
      <div className="search__res" aria-live="polite">
        {norm(q).length < 2 ? (
          <p className="search__hint">Начните печатать — например, &quot;город&quot; или &quot;дезактивация&quot;.</p>
        ) : hits.length === 0 ? (
          <p className="search__hint">Ничего не нашлось. Попробуйте другое слово.</p>
        ) : (
          <ul>
            {hits.map((h, i) => (
              <li key={`${h.href}-${i}`}>
                <HitLink href={h.href} onClick={onClose}>
                  <span className="search__ico">
                    {h.cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={coverSrc(h.cover, 600)} alt="" draggable={false} />
                    ) : (
                      <IconSearch size={16} />
                    )}
                  </span>
                  <span className="search__txt">
                    <b>{h.title}</b>
                    {h.sub && <small>{h.sub}</small>}
                  </span>
                  <span className="search__kind">{h.kind}</span>
                </HitLink>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

// ссылка с #якорем — обычная (чтобы сработал переход к записи на той же странице), остальные — быстрые
function HitLink({ href, onClick, children }: { href: string; onClick: () => void; children: React.ReactNode }) {
  if (href.includes("#"))
    return (
      <a href={asset(href)} onClick={onClick} className="search__hit">
        {children}
      </a>
    );
  return (
    <Link href={href} onClick={onClick} className="search__hit">
      {children}
    </Link>
  );
}
