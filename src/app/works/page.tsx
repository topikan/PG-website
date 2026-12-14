"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Каталог переехал на главную. Старая ссылка /works/ просто ведёт туда.
export default function WorksRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/#works");
  }, [router]);
  return null;
}
