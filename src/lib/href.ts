/*
  Адрес из ссылки автора [слова](адрес) — куда она ведёт на самом деле.
  Автор может написать внешний сайт без https:// — «rodionfrontend.ru» или по образцу внутренних
  ссылок «/rodionfrontend.ru». Первая часть адреса с точкой и доменом в конце (.ru, .com, .рф…) — это
  чужой сайт: открываем https://… У адресов самого сайта в первой части точки не бывает (/book/…, /news/…).
*/
const DOMAIN = /^(?:www\.)?[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.(?:[a-z]{2,24}|рф|бел|укр|рус|қаз)(?::\d{2,5})?$/iu;

export function authorHref(raw: string): { href: string; internal: boolean } | null {
  const h = raw.trim();
  if (/^https?:\/\//i.test(h)) return { href: h, internal: false };
  if (h.startsWith("//")) return null;
  const bare = h.startsWith("/") ? h.slice(1) : h;
  const first = bare.split(/[/?#]/)[0];
  if (first && DOMAIN.test(first)) return { href: `https://${bare}`, internal: false };
  if (h.startsWith("/")) return { href: h, internal: true };
  return null;
}
