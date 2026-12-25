import type { Metadata } from "next";
import Donate from "@/components/Donate";

export const metadata: Metadata = { title: "Разовый донат" };

// Отдельная страница доната — для ссылок (в FAQ, соцсетях). Те же способы, что в «Контактах»; сюда ведёт кнопка в меню.
export default function DonatePage() {
  return (
    <div className="container page donatepage">
      <h1 className="page__title">Разовый донат</h1>
      <Donate inModal />
    </div>
  );
}
