import type { Metadata } from "next";
import Cabinet from "@/components/account/Cabinet";

export const metadata: Metadata = { title: "Личный кабинет" };

export default function AccountPage() {
  return <Cabinet />;
}
