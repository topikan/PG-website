// Пока сайт живёт на GitHub Pages: статический экспорт, без сервера.
// BASE_PATH задаётся в GitHub Actions (например, /PG-website), локально пустой.
const basePath = process.env.BASE_PATH || "";

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
};

export default nextConfig;
