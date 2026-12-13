import type { Metadata } from "next";
import WorksGrid from "@/components/WorksGrid";

export const metadata: Metadata = { title: "Произведения" };

export default function WorksPage() {
  return (
    <div className="container page">
      <WorksGrid title="Все произведения" withTabs />
    </div>
  );
}
