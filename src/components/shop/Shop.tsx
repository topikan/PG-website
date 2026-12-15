"use client";

import Link from "next/link";
import { useState } from "react";
import { coverSrc } from "@/lib/asset";
import { kindText, loadProducts, rub, stockText, useShopVersion, type Kind, type Product } from "@/lib/shop";
import { useAccount } from "../RoleProvider";

// Картинка товара: загруженная, обложка книги или фирменная заглушка
export function ProductPic({ p, i = 0, big = false }: { p: Product; i?: number; big?: boolean }) {
  const src = p.images[i];
  if (src)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img className="pp__img" src={src.startsWith("/covers/") ? coverSrc(src, big ? 1200 : 600) : src} alt="" draggable={false} />
    );
  return (
    <span className="pp__ph" aria-hidden>
      <span className="pp__mark">ПГ</span>
      <span className="pp__ph-t">{p.kind === "merch" ? "мерч" : "книга"}</span>
    </span>
  );
}

export default function Shop() {
  const { ready } = useAccount();
  useShopVersion();
  const [f, setF] = useState<"all" | Kind>("all");
  const all = ready ? loadProducts().filter((p) => !p.off) : [];
  const list = all.filter((p) => f === "all" || p.kind === f);
  return (
    <div className="container page shop">
      <div className="shop__head">
        <div>
          <h1 className="page__title">Магазин</h1>
          <p className="shop__lead">Бумажные книги с автографом и вещи по мотивам историй. Оплата и доставка — по договорённости с автором после заявки.</p>
        </div>
        <div className="adm__filters" role="tablist" aria-label="Что показать">
          {(
            [
              ["all", "Всё"],
              ["book", "Книги"],
              ["merch", "Мерч"],
            ] as const
          ).map(([id, l]) => (
            <button key={id} role="tab" aria-selected={f === id} className={f === id ? "is-on" : ""} onClick={() => setF(id)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      {!ready ? (
        <div className="shop__grid">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="pcard pcard--sk" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <p className="cab__empty">Здесь пока пусто — загляните позже.</p>
      ) : (
        <div className="shop__grid">
          {list.map((p) => (
            <Link key={p.slug} href={`/shop/${p.slug}/`} className={`pcard ${p.stock === "out" ? "is-out" : ""}`}>
              <span className={`pcard__pic ${p.kind === "book" ? "is-book" : ""}`}>
                <ProductPic p={p} />
                <span className={`pcard__stock is-${p.stock}`}>{stockText[p.stock]}</span>
              </span>
              <span className="pcard__kind">{kindText[p.kind]}</span>
              <span className="pcard__title">{p.title}</span>
              <span className="pcard__price">{p.price ? rub(p.price) : "Цена по запросу"}</span>
            </Link>
          ))}
        </div>
      )}
      <section className="shop__how">
        <div>
          <b>1</b>
          <span>Оставьте заявку на странице товара — это бесплатно и ни к чему не обязывает.</span>
        </div>
        <div>
          <b>2</b>
          <span>Автор свяжется с вами, подтвердит наличие и стоимость доставки.</span>
        </div>
        <div>
          <b>3</b>
          <span>Оплачиваете удобным способом — и посылка уезжает к вам.</span>
        </div>
      </section>
    </div>
  );
}
