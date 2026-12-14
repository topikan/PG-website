import WorksGrid from "@/components/WorksGrid";
import { AdBanner, SubscribeBanner } from "@/components/Blocks";

// Главная по макету автора: под шапкой сразу лента всех произведений
export default function Home() {
  return (
    <div className="container">
      <WorksGrid homeLimit={12} />

      {/* Рекламные баннеры (управляются из админки; скрытые не показываются) */}
      <AdBanner
        title="Второй канал автора"
        text="Лекции, обзоры и закулисье создания аудиофильмов."
        cta="Смотреть"
        href="https://youtube.com/@pal_gorodensky"
      />
      <AdBanner title="Скрытый слот" text="" cta="" href="#" hidden />

      <SubscribeBanner />
    </div>
  );
}
