import type { Metadata } from "next";
import Contacts from "@/components/pages/Contacts";

export const metadata: Metadata = { title: "Контакты" };

export default function ContactsPage() {
  return <Contacts />;
}
