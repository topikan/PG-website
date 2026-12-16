/*
  Настройки из админки. В прототипе хранятся в этом браузере, на сервере — в базе.
  - access: доступ к эпизоду (книга/эпизод → версия → уровень), перекрывает данные книги;
  - order: порядок произведений в ленте;
  - slidesOff / bannersOff: выключенные баннеры.
*/
import type { Format } from "@/data/works";
import type { Level } from "./access";
import { storeGet, storePut } from "./store";

export type Overrides = {
  access?: Record<string, Partial<Record<Format, Level>>>;
  order?: string[];
  slidesOff?: string[];
  bannersOff?: string[];
  bannersOn?: string[]; // включённые скрытые баннеры
};

// до первой отрисовки в браузере настройки не читаем — иначе страница не совпадёт с заготовленной
let hydrated = false;
export const markHydrated = () => {
  hydrated = true;
};
export const isHydrated = () => hydrated;

export function getOverrides(): Overrides {
  if (typeof window === "undefined" || !hydrated) return {};
  const v = storeGet<Overrides>("overrides");
  return v && typeof v === "object" ? v : {};
}

export function saveOverrides(o: Overrides) {
  return storePut("overrides", o);
}

// упорядочить по списку из админки; новые произведения — в конце
export function applyOrder<T extends { slug: string }>(
  list: T[],
  order?: string[],
): T[] {
  if (!order?.length) return list;
  const pos = (s: string) => {
    const i = order.indexOf(s);
    return i === -1 ? 1e6 : i;
  };
  return [...list].sort((a, b) => pos(a.slug) - pos(b.slug));
}
