"use client";

import { useRouter } from "next/navigation";
import Modal from "./Modal";
import { useAccount } from "./RoleProvider";

// Страница произведения 18+: сначала спрашиваем возраст. Ответ запоминается.
export default function AdultGate({ adult }: { adult: boolean }) {
  const { ready, adult: pref, setAdult } = useAccount();
  const router = useRouter();
  if (!adult || !ready || pref === "yes") return null;
  return (
    <Modal title="Только для взрослых" onClose={() => {}} closable={false} className="modal--adult">
      <div className="agegate">
        <div className="agegate__mark">18+</div>
        <p>
          {pref === "hide"
            ? "Вы скрыли произведения 18+ в настройках кабинета. Показать их снова?"
            : "В этом произведении есть сцены и лексика для взрослых. Вам уже исполнилось 18 лет?"}
        </p>
        <div className="agegate__btns">
          <button className="btn btn--red" onClick={() => setAdult("yes")} data-autofocus>
            Мне есть 18
          </button>
          <button className="btn btn--ghost" onClick={() => router.push("/")}>
            Вернуться в каталог
          </button>
        </div>
      </div>
    </Modal>
  );
}
