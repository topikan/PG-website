import type { Metadata } from "next";
import Cabinet from "@/components/account/Cabinet";

export const metadata: Metadata = { title: "Личный кабинет", robots: { index: false, follow: false } };

export default function AccountPage() {
  return <Cabinet />;
}
