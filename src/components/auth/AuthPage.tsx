"use client";

import Link from "next/link";
import { useAccount } from "../RoleProvider";

// Рамка страниц входа: если уже вошли — не показываем форму ещё раз
export default function AuthPage({
  title,
  children,
  guestOnly = true,
}: {
  title: string;
  children: React.ReactNode;
  guestOnly?: boolean;
}) {
  const { account, ready, logout } = useAccount();
  const signedIn =
    ready &&
    account &&
    !(account.via === "email" && account.emailConfirmed === false);
  return (
    <div className="container page auth-page">
      <div className="auth-card">
        <h1 className="auth-card__title">{title}</h1>
        {!ready ? (
          <div className="auth__skeleton" aria-hidden />
        ) : guestOnly && signedIn ? (
          <div className="auth auth--sent">
            <p>
              Вы вошли как <b>{account.name}</b>.
            </p>
            <Link href="/account/" className="btn btn--red">
              Личный кабинет
            </Link>
            <button className="btn btn--ghost" onClick={logout}>
              Выйти и войти другим аккаунтом
            </button>
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
