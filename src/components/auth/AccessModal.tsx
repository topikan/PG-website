"use client";

import Link from "next/link";
import { useState } from "react";
import Modal from "../Modal";
import { useAccount } from "../RoleProvider";
import { LoginForm, RegisterForm } from "./AuthForms";
import { PriceMonth } from "../Price";
import { SubscribeFlow } from "../sub/Subscribe";
import { sitePages, useSiteVersion, withPrices } from "@/lib/site";

/*
  Одно окно «Регистрация / Вход / Подписка» — открывается по нажатию на надпись доступа под эпизодом.
  У каждого действия есть и своя страница (/register/, /login/, /subscribe/).
*/
type Tab = "register" | "login" | "subscribe";

export default function AccessModal({
  initial,
  onClose,
  note,
  subFirst,
}: {
  initial: "register" | "subscribe";
  onClose: () => void;
  note?: string; // пояснение сверху (например, почему нужен вход)
  subFirst?: boolean; // гостю сразу показать вкладку «Подписка» (кнопка в меню)
}) {
  useSiteVersion();
  const { account, role } = useAccount();
  const [tab, setTab] = useState<Tab>(
    account || subFirst ? "subscribe" : initial === "subscribe" ? "register" : initial,
  );
  const [justIn, setJustIn] = useState(false);
  const tabs: [Tab, string][] = account
    ? [["subscribe", "Подписка"]]
    : [
        ["register", "Регистрация"],
        ["login", "Вход"],
        ["subscribe", "Подписка"],
      ];

  // вошли, а нужна была подписка — сразу показываем её; нужна была только регистрация — закрываем
  const done = () => {
    if (initial === "subscribe") {
      setJustIn(true);
      setTab("subscribe");
    } else onClose();
  };

  return (
    <Modal
      title={account && !justIn ? (role === "subscriber" ? "Продлить подписку" : "Платная подписка") : "Доступ к произведениям"}
      onClose={onClose}
      className={`modal--access ${account && tab === "subscribe" ? "modal--pay" : ""}`}
    >
      {note && <p className="access__note">{note}</p>}
      {tabs.length > 1 && (
        <div className="atabs" role="tablist">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? "is-on" : ""}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {tab === "register" && (
        <RegisterForm onDone={done} onSwitch={() => setTab("login")} />
      )}
      {tab === "login" && (
        <LoginForm onDone={done} onSwitch={() => setTab("register")} />
      )}
      {tab === "subscribe" && (
        <div className="asub">
          {justIn && (
            <p className="asub__ok">Вы вошли. Осталось оформить подписку.</p>
          )}
          <div className="asub__price">
            <PriceMonth suffix="" /> <span>в месяц</span>
          </div>
          {role !== "subscriber" && (
            <ul className="auth__perks">
              {/* тот же список, что Павел пишет в админке: «Страницы» → «Подписка» → «Что даёт подписка» */}
              {sitePages()
                .sub.perks.filter((t) => t.trim())
                .map((t, i) => (
                  <li key={i}>{withPrices(t)}</li>
                ))}
            </ul>
          )}
          {account ? (
            <div className="asub__flow">
              <SubscribeFlow />
              <Link href="/subscribe/" className="asub__more" onClick={onClose}>
                Подробнее о подписке и частые вопросы
              </Link>
            </div>
          ) : (
            <>
              <p className="auth__muted">
                Подписка привязывается к аккаунту — сначала зарегистрируйтесь
                или войдите.
              </p>
              <button
                className="btn btn--red auth__submit"
                onClick={() => setTab("register")}
              >
                Зарегистрироваться
              </button>
              <button
                className="btn btn--ghost auth__submit"
                onClick={() => setTab("login")}
              >
                У меня есть аккаунт
              </button>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
