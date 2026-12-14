import type { Metadata } from "next";
import AuthPage from "@/components/auth/AuthPage";
import { LoginForm } from "@/components/auth/AuthForms";

export const metadata: Metadata = { title: "Вход" };

export default function LoginPage() {
  return (
    <AuthPage title="Вход">
      <LoginForm />
    </AuthPage>
  );
}
