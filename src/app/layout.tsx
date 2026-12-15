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
import RoleProvider, { RoleSwitcher } from "@/components/RoleProvider";
import PlayerProvider from "@/components/player/PlayerProvider";
import MiniPlayer from "@/components/player/MiniPlayer";
import SubReminder from "@/components/sub/SubReminder";
import ContentGuard from "@/components/ContentGuard";
import { asset } from "@/lib/asset";

export const metadata: Metadata = {
  title: { default: "Паль Городенский — официальный сайт автора", template: "%s — Паль Городенский" },
  description: "Аудиофильмы, книги и видео Паля Городенского, писателя-декламатора.",
  // Прототип: закрыт от поисковиков
  robots: { index: false, follow: false },
  manifest: asset("/manifest.webmanifest"),
  icons: {
    icon: [
      { url: asset("/icons/icon-32.png"), sizes: "32x32", type: "image/png" },
      { url: asset("/icons/icon-192.png"), sizes: "192x192", type: "image/png" },
    ],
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
    <html lang="ru">
      <body>
        <RoleProvider>
          <PlayerProvider>
            <ContentGuard />
            <Smoke />
            <Header />
            <SubReminder />
            <main className="main">{children}</main>
            <Footer />
            {/* плеер живёт в общем каркасе — звук не прерывается при переходах */}
            <MiniPlayer />
            <RoleSwitcher />
          </PlayerProvider>
        </RoleProvider>
      </body>
    </html>
  );
}
