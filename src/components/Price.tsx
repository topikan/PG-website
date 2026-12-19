"use client";

import { prices, sitePages, usdText, useSiteVersion, withPrices } from "@/lib/site";

// Цена подписки и короткий текст про неё — из админки (Настройки и «Страницы» → «Подписка»)
export function PriceMonth({ suffix = " в месяц" }: { suffix?: string }) {
  useSiteVersion();
  return (
    <>
      {usdText(prices().month)}
      {suffix}
    </>
  );
}

export function SubHomeText() {
  useSiteVersion();
  const t = sitePages().sub.home;
  return t ? <p>{withPrices(t)}</p> : null;
}
