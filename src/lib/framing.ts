import type { CSSProperties } from "react";

// Кадр картинки внутри баннера: точка фокуса (x, y в %) и увеличение (1 = без увеличения)
export type Pos = { x: number; y: number; z: number };
export const POS0: Pos = { x: 50, y: 50, z: 1 };

export function parsePos(css?: string): Pos | undefined {
  const m = css?.match(/^(\d+(?:\.\d+)?)% (\d+(?:\.\d+)?)%$/);
  return m ? { x: +m[1], y: +m[2], z: 1 } : undefined;
}

export function cleanPos(p?: Partial<Pos>): Pos | undefined {
  if (!p || typeof p !== "object") return undefined;
  const n = (v: unknown, lo: number, hi: number, d: number) =>
    typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
  return { x: n(p.x, 0, 100, 50), y: n(p.y, 0, 100, 50), z: n(p.z, 1, 3, 1) };
}

// Стиль для <img>: сдвиг кадра + увеличение (через CSS-переменную, чтобы не мешать эффекту наведения)
export function posStyle(p?: Pos): CSSProperties | undefined {
  if (!p) return undefined;
  return {
    objectPosition: `${p.x}% ${p.y}%`,
    transformOrigin: `${p.x}% ${p.y}%`,
    ["--z" as string]: String(p.z),
  } as CSSProperties;
}
