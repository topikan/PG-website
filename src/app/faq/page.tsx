import type { Metadata } from "next";
import Faq from "@/components/faq/Faq";

export const metadata: Metadata = { title: "Вопросы и ответы" };

export default function FaqPage() {
  return <Faq />;
}
