import WorksGrid from "@/components/WorksGrid";
import { AdBanner, SubscribeBanner } from "@/components/Blocks";

// Главная — это и есть каталог: под шапкой все произведения порциями по 12, с выбором формата
export default function Home() {
  return (
    <div className="container">
      <WorksGrid title="Произведения" withTabs pageSize={12} />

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
