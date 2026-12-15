"use client";

import { usePathname } from "next/navigation";
import { useAccount } from "@/components/RoleProvider";
import { findWork, useCatalogVersion } from "@/lib/catalog";
import { findProduct, useShopVersion } from "@/lib/shop";
import { Placeholder } from "@/components/Blocks";
import BookView from "./BookView";
import ReadView from "./ReadView";
import ShopItemView from "./ShopItemView";

/*
  Страница «не найдено». Пока нет сервера, у книг, добавленных в админке, нет заранее собранных
  страниц — поэтому их адреса (/book/новая-книга/) открываются здесь: если такая книга есть в каталоге,
  показываем её. На сервере это не понадобится.
*/
export default function NotFoundView() {
  const path = usePathname() || "";
  const { ready } = useAccount();
  useCatalogVersion(ready);
  useShopVersion();
  // до запуска в браузере — нейтральная заготовка (совпадает с заранее собранной страницей)
  if (!ready)
    return (
      <div className="container page">
        <div className="auth__skeleton" aria-hidden />
      </div>
    );
  const m = path.match(/^\/(book|shop)\/([a-z0-9-]+)\/?(read\/?)?$/);
  // товар магазина (добавлен в админке) или бумажная версия книги
  if (m && m[1] === "shop" && !m[3] && (findProduct(m[2]) || findWork(m[2])?.paper)) return <ShopItemView slug={m[2]} />;
  if (m && m[1] === "book" && findWork(m[2])) return m[3] ? <ReadView slug={m[2]} /> : <BookView slug={m[2]} />;
  return <Placeholder title="Страница не найдена" stage="404" />;
}
