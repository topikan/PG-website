import Hero from "@/components/Hero";
import WorksGrid from "@/components/WorksGrid";
import { AdBanner, SubscribeBanner } from "@/components/Blocks";

export default function Home() {
  return (
    <div className="container">
      {/* Блок 1: логотип, счётчики и слайдер новинок */}
      <Hero />

      {/* Блок 2: все произведения лентой, каждая обложка ведёт на страницу книги */}
      <WorksGrid />

      {/* Блок 3: рекламный баннер (управляется из админки) */}
      <AdBanner
        title="Второй канал автора"
        text="Лекции, обзоры и закулисье создания аудиофильмов."
        cta="Смотреть"
        href="https://youtube.com/@pal_gorodensky"
      />
      <AdBanner title="Скрытый слот" text="" cta="" href="#" hidden />

      {/* Блок 4: подписка */}
      <SubscribeBanner />
    </div>
  );
}
