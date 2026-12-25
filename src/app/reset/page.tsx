import type { Metadata } from "next";
import AuthPage from "@/components/auth/AuthPage";
import { ResetForm } from "@/components/auth/AuthForms";

export const metadata: Metadata = { title: "Восстановление пароля", robots: { index: false, follow: false } };

export default function ResetPage() {
  return (
    <AuthPage title="Восстановить пароль">
      <ResetForm />
    </AuthPage>
  );
}
