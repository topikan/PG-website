// Сайт работает на своём сервере (Node.js за Caddy): страницы + API + база.
/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
  env: { NEXT_PUBLIC_BASE_PATH: "" },
};

export default nextConfig;
