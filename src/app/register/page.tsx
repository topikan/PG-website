import type { Metadata } from "next";
import AuthPage from "@/components/auth/AuthPage";
import { RegisterForm } from "@/components/auth/AuthForms";

export const metadata: Metadata = { title: "Регистрация", robots: { index: false, follow: false } };

export default function RegisterPage() {
  return (
    <AuthPage title="Регистрация">
      <RegisterForm />
    </AuthPage>
  );
}
