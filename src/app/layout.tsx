import type { Metadata, Viewport } from "next";
import "@fontsource/oswald/500.css";
import "@fontsource/oswald/600.css";
import "@fontsource/oswald/700.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Smoke from "@/components/Smoke";
import RoleProvider from "@/components/RoleProvider";
import PlayerProvider from "@/components/player/PlayerProvider";
import MiniPlayer from "@/components/player/MiniPlayer";
import MailReminder from "@/components/auth/MailReminder";
import SubReminder from "@/components/sub/SubReminder";
import ContentGuard from "@/components/ContentGuard";
import { asset } from "@/lib/asset";
// шрифт заголовков — свой, с сайта (раньше его не было, и браузер подставлял узкий Arial Narrow — буквы слипались)
import "@fontsource/oswald/cyrillic-500.css";
import "@fontsource/oswald/cyrillic-600.css";
import "@fontsource/oswald/latin-500.css";
import "@fontsource/oswald/latin-600.css";
// ударения: заголовкам (Oswald) — русский набор последним; тексту (Inter) — свой файл с буквами и знаком ударения вместе
import "@fontsource/oswald/cyrillic-700.css";
import "./fonts-accent.css";

export const metadata: Metadata = {
  // так сайт называется в поисковиках и во вкладке браузера (по просьбе автора)
  title: { default: "Паль Городенский (официальный сайт писателя)", template: "%s — Паль Городенский (официальный сайт писателя)" },
  description: "Официальный сайт писателя Паля Городенского: аудиокниги, аудиофильмы, книги и видео.",
  applicationName: "Паль Городенский",
  metadataBase: new URL(process.env.SITE_URL || "https://gorodensky.net"),
  openGraph: {
    type: "website",
    siteName: "Паль Городенский (официальный сайт писателя)",
    title: "Паль Городенский (официальный сайт писателя)",
    description: "Официальный сайт писателя Паля Городенского: аудиокниги, аудиофильмы, книги и видео.",
    locale: "ru_RU",
    images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: "ПГ" }],
  },
  // открыт для поисковиков; пока сайт закрыт таймером, индексацию запрещает Caddy (X-Robots-Tag)
  robots: { index: true, follow: true },
  manifest: asset("/manifest.webmanifest"),
  icons: {
    icon: [
      { url: asset("/icons/icon-32.png"), sizes: "32x32", type: "image/png" },
      { url: asset("/icons/icon-192.png"), sizes: "192x192", type: "image/png" },
      { url: asset("/icons/icon-512.png"), sizes: "512x512", type: "image/png" },
    ],
    shortcut: asset("/favicon.ico"),
    apple: asset("/icons/icon-180.png"),
  },
};

export const viewport: Viewport = {
  themeColor: "#0D0D0D",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <head>
        {/* запасной вариант: если данные не пришли за 6 с — показываем обложки как есть */}
        <script dangerouslySetInnerHTML={{ __html: "setTimeout(function(){document.documentElement.classList.add('pg-ready')},6000)" }} />
        <noscript>
          <style>{".cover__img,.slider__pic-img{opacity:1!important}"}</style>
        </noscript>
      </head>
      <body>
        <RoleProvider>
          <PlayerProvider>
            <ContentGuard />
            <Smoke />
            <Header />
            <MailReminder />
            <SubReminder />
            <main className="main">{children}</main>
            <Footer />
            {/* плеер живёт в общем каркасе — звук не прерывается при переходах */}
            <MiniPlayer />
          </PlayerProvider>
        </RoleProvider>
      </body>
    </html>
  );
}
