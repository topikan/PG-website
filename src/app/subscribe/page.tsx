import type { Metadata } from "next";
import Subscribe from "@/components/sub/Subscribe";

export const metadata: Metadata = { title: "Подписка" };

export default function SubscribePage() {
  return <Subscribe />;
}
