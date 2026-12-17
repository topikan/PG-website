"use client";

// Запрос к серверу сайта: JSON туда и обратно, cookie входа — автоматически
const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

export type ApiResult<T = unknown> = { ok: boolean; status: number; data: T & { error?: string; fields?: Record<string, string> } };

export async function api<T = unknown>(path: string, method: "GET" | "POST" | "PATCH" | "DELETE" = "GET", body?: unknown): Promise<ApiResult<T>> {
  try {
    const r = await fetch(`${base}/api/${path}`, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Нет связи с сервером. Проверьте интернет." } as T & { error: string } };
  }
}
