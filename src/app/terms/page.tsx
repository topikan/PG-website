import type { Metadata } from "next";
import Legal from "@/components/pages/Legal";

export const metadata: Metadata = { title: "Пользовательское соглашение" };

export default function TermsPage() {
  return <Legal kind="terms" title="Пользовательское соглашение" />;
}
