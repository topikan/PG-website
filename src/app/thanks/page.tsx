import type { Metadata } from "next";
import Thanks from "@/components/pages/Thanks";

export const metadata: Metadata = { title: "Благодарности" };

export default function ThanksPage() {
  return <Thanks />;
}
