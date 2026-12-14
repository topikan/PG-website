import type { Metadata } from "next";
import AuthPage from "@/components/auth/AuthPage";
import { RegisterForm } from "@/components/auth/AuthForms";

export const metadata: Metadata = { title: "Регистрация" };

export default function RegisterPage() {
  return (
    <AuthPage title="Регистрация">
      <RegisterForm />
    </AuthPage>
  );
}
