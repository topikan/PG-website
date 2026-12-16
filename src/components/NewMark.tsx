"use client";

import { useUpdates } from "@/lib/updates";
import { useAccount } from "./RoleProvider";

// «Новое» на обложке: в книге вышла новая глава/серия/версия, а читатель её ещё не открывал
export default function NewMark({ slug }: { slug: string }) {
  const { ready } = useAccount();
  const u = useUpdates(ready);
  if (!u.works.includes(slug)) return null;
  return <span className="covernew">Новое</span>;
}
