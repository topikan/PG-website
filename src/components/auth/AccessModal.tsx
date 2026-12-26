"use client";

import { useState } from "react";
import Modal from "../Modal";
import { useAccount, verified } from "../RoleProvider";
import { ConfirmCode, LoginForm, RegisterForm } from "./AuthForms";

/*
  Окно «Регистрация / Вход» — открывается по нажатию на надпись «Откроется после бесплатной регистрации», на лайк гостя и т. п.
  Подписка — отдельной страницей /subscribe/ (в окне ей тесно: шаги оплаты, реквизиты, чек).
*/
type Tab = "register" | "login";

export default function AccessModal({
  initial,
  onClose,
  note,
}: {
  initial: Tab;
  onClose: () => void;
  note?: string; // пояснение сверху (например, почему нужен вход)
}) {
  const [tab, setTab] = useState<Tab>(initial);
  const { account } = useAccount();
  // уже зарегистрирован, но почту не подтвердил — сразу поле для кода
  if (account && !verified(account))
    return (
      <Modal title="Доступ к произведениям" onClose={onClose} className="modal--access">
        <ConfirmCode onDone={onClose} />
      </Modal>
    );
  return (
    <Modal title="Доступ к произведениям" onClose={onClose} className="modal--access">
      {note && <p className="access__note">{note}</p>}
      <div className="atabs atabs--two" role="tablist">
        {(
          [
            ["register", "Регистрация"],
            ["login", "Вход"],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === "register" ? <RegisterForm onDone={onClose} onSwitch={() => setTab("login")} /> : <LoginForm onDone={onClose} onSwitch={() => setTab("register")} />}
    </Modal>
  );
}
