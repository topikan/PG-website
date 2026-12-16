// Префикс для файлов из /public: на GitHub Pages сайт лежит в подпапке репозитория.
const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

export function asset(path: string): string {
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

// Адрес обложки: встроенная (/covers/имя → имя-600.webp / -1200.webp) или загруженная в админке (картинка целиком)
export function coverSrc(cover: string, size: 600 | 1200 = 600): string {
  if (cover.startsWith("/media/img/")) return asset(cover); // загружена в админке
  return cover.startsWith("data:image/")
    ? cover
    : asset(`${cover}-${size}.webp`);
}
