// Префикс для файлов из /public: на GitHub Pages сайт лежит в подпапке репозитория.
const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

export function asset(path: string): string {
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}
