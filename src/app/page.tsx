import WorksGrid from "@/components/WorksGrid";
import { SubscribeBanner } from "@/components/Blocks";
import HomeBanners from "@/components/HomeBanners";

// Главная — это и есть каталог: под шапкой все произведения порциями по 12, с выбором формата
export default function Home() {
  return (
    <div className="container">
      <WorksGrid title="Произведения" pageSize={12} />

      {/* Рекламные баннеры — управляются из админки */}
      <HomeBanners />

      <SubscribeBanner />
    </div>
  );
}
