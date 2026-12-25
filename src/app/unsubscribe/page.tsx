import type { Metadata } from "next";
import Unsubscribe from "@/components/pages/Unsubscribe";

export const metadata: Metadata = { title: "Отписка от писем", robots: { index: false, follow: false } };

export default function UnsubscribePage() {
  return <Unsubscribe />;
}
