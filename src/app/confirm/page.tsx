import type { Metadata } from "next";
import ConfirmLink from "@/components/auth/ConfirmLink";

export const metadata: Metadata = { title: "Подтверждение почты" };

export default function ConfirmPage() {
  return <ConfirmLink />;
}
