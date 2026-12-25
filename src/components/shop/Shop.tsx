"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Product } from "@/data/shop";
import { siteShop } from "@/lib/site";
import Rich from "../Rich";
import { goodsSrc, hasNumPrice, loadProducts, priceNote, productPrice, useShopVersion } from "@/lib/shop";
import { useAccount } from "../RoleProvider";
import { useUpdates } from "@/lib/updates";
import AccessModal from "../auth/AccessModal";
import { IconBell } from "../Icons";

// Фото товара или фирменная заглушка (если фото ещё нет)
export function ProductPic({ p, i = 0, big = false }: { p: Product; i?: number; big?: boolean }) {
  const src = p.images[i];
  if (src)
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={`pp__img ${src.startsWith("/covers/") ? "pp__img--cover" : ""}`} src={goodsSrc(src, big)} alt="" draggable={false} />;
  return (
    <span className="pp__ph" aria-hidden>
      <span className="pp__mark">ПГ</span>
      <span className="pp__ph-t">фото скоро</span>
    </span>
  );
}

export function ProductCard({ p, isNew = false }: { p: Product; isNew?: boolean }) {
  return (
    <Link href={`/shop/${p.slug}/`} className="pcard">
      {isNew && <span className="newdot pcard__dot" aria-label="Новый товар" />}
      <span className="pcard__pic">
        <ProductPic p={p} />
      </span>
      {/* дефис не переносим: «Люди-Нелюди» не разрывается на две строки */}
      <span className="pcard__title">{p.title.replace(/-/g, "\u2011")}</span>
      <span className="pcard__price">
        <span className="pprice">{productPrice(p)}</span>
        {priceNote(p) && <small className="pcard__note"> {priceNote(p)}</small>}
      </span>
    </Link>
  );
}

const Texts = ({ list, cls }: { list: string[]; cls: string }) =>
  list.length ? (
    <div className={cls}>
      {list.map((t) => (
        <p key={t}>{t}</p>
      ))}
    </div>
  ) : null;

/*
  Витрина: «Всё» и разделы (печатные издания, сувениры, одежда), внутри — подразделы с описаниями.
  Выбор раздела запоминается в адресе (#print, #magnets…) — ссылкой можно поделиться.
*/
// «Следить за обновлениями магазина» — как у проектов: колокольчик, только для зарегистрированных
function FollowShop() {
  const { ready, account, notify, setNotify } = useAccount();
  const [gate, setGate] = useState(false);
  if (!ready) return null;
  const on = !!account && !!notify.shop;
  return (
    <>
      <button className={`follow ${on ? "is-on" : ""}`} aria-pressed={on} onClick={() => (account ? setNotify({ ...notify, shop: !notify.shop }) : setGate(true))}>
        <IconBell size={18} /> {on ? "Вы следите за обновлениями магазина" : "Следить за обновлениями магазина"}
      </button>
      {gate && <AccessModal initial="register" onClose={() => setGate(false)} />}
    </>
  );
}

export default function Shop() {
  const { ready } = useAccount();
  useShopVersion();
  const upd = useUpdates(ready);
  const fresh = new Set(upd.shop);
  const { intro, allText, sections, subs } = siteShop();
  const ids = [...sections, ...subs].map((s) => s.id).join(",");
  const [sel, setSel] = useState("all");
  // раздел с подразделами сразу открывается на первом из них (просьба автора)
  const firstSub = (id: string) => {
    const l = subs.filter((s) => s.section === id);
    return l.length > 1 ? l[0].id : id;
  };
  const isFirst = (id: string) => subs.some((s) => s.id === id && firstSub(s.section) === id);
  useEffect(() => {
    const read = () => {
      const h = decodeURIComponent(window.location.hash.slice(1));
      setSel(h && ids.split(",").includes(h) ? firstSub(h) : "all");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  const go = (id0: string) => {
    const id = firstSub(id0);
    setSel(id);
    history.replaceState(null, "", id === "all" ? window.location.pathname : `#${id}`);
  };

  const products = ready ? loadProducts().filter((p) => !p.off) : [];
  const curSub = subs.find((s) => s.id === sel);
  const curSection = curSub ? curSub.section : sel;
  const shownSections = sections.filter((s) => curSection === "all" || s.id === curSection);

  return (
    <div className="container page shop">
      <div className="news__head">
        <h1 className="page__title">Магазин</h1>
        <FollowShop />
      </div>
      <div className="shop__intro">
        <Rich text={intro} keyClass="shop__intro-key" />
      </div>

      <nav className="shop__tabs" aria-label="Разделы магазина">
        {[{ id: "all", title: "Всё" }, ...sections].map((s) => (
          <button key={s.id} className={curSection === s.id ? "is-on" : ""} aria-pressed={curSection === s.id} onClick={() => go(s.id)}>
            {s.title}
            {products.some((p) => fresh.has(p.slug) && (s.id === "all" || subs.some((x) => x.id === p.cat && x.section === s.id))) && <span className="newdot" aria-label="Есть новое" />}
          </button>
        ))}
      </nav>

      {curSection === "all" && <p className="shop__lead">{allText}</p>}
      {curSection !== "all" && subs.filter((s) => s.section === curSection).length > 1 && (
        <div className="shop__chips">
          {subs
            .filter((s) => s.section === curSection)
            .map((s) => (
              <button key={s.id} className={sel === s.id ? "is-on" : ""} aria-pressed={sel === s.id} onClick={() => go(s.id)}>
                {s.title}
                {!products.some((p) => p.cat === s.id) && <small> · скоро</small>}
                {products.some((p) => p.cat === s.id && fresh.has(p.slug)) && <span className="newdot" aria-label="Есть новое" />}
              </button>
            ))}
        </div>
      )}

      {!ready ? (
        <div className="shop__grid">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="pcard pcard--sk" />
          ))}
        </div>
      ) : (
        shownSections.map((sec) => (
          <section key={sec.id} className="shop__sec">
            {(!curSub || isFirst(curSub.id)) && (
              <>
                <h2 className="shop__h2">{sec.title}</h2>
                <Texts list={sec.text} cls="shop__desc" />
              </>
            )}
            {subs
              .filter((s) => s.section === sec.id && (!curSub || s.id === curSub.id))
              .map((sub) => {
                const list = products.filter((p) => p.cat === sub.id);
                return (
                  <div key={sub.id} className="shop__sub" id={`sub-${sub.id}`}>
                    {sub.title !== sec.title && (
                      <h3 className="shop__h3">
                        {sub.title}
                        {list.some((p) => fresh.has(p.slug)) && <span className="newdot" aria-label="Есть новое" />}
                      </h3>
                    )}
                    <Texts list={sub.text} cls="shop__desc" />
                    {list.length > 0 ? (
                      <div className="shop__grid">
                        {list.map((p) => (
                          <ProductCard key={p.slug} p={p} isNew={fresh.has(p.slug)} />
                        ))}
                      </div>
                    ) : (
                      <p className="shop__soon">{sub.soon || "Скоро появятся"}</p>
                    )}
                  </div>
                );
              })}
          </section>
        ))
      )}
    </div>
  );
}
