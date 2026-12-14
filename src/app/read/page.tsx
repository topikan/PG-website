import type { Metadata } from "next";
import { Placeholder } from "@/components/Blocks";

export const metadata: Metadata = { title: "Читалка" };

export default function ReadPage() {
  return (
    <Placeholder title="Читалка" stage="Этап 4">
      <p>Текст главы с выбором размера шрифта, оглавлением и фрагментом для тех, у кого нет доступа.</p>
    </Placeholder>
  );
}
