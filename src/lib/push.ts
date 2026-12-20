"use client";

import { api } from "./api";

/*
  Push-уведомления на этом устройстве: включить / выключить / проверить.
  На iPhone и iPad браузер разрешает push только из значка сайта на экране «Домой».
*/
const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

export type PushState = "unsupported" | "ios-needs-icon" | "denied" | "off" | "on";

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

async function reg(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  const r = (await navigator.serviceWorker.getRegistration(`${base}/`)) || (await navigator.serviceWorker.register(`${base}/sw.js`, { scope: `${base}/` }).catch(() => null));
  return r ? navigator.serviceWorker.ready : null;
}

export async function pushState(): Promise<PushState> {
  if (typeof window === "undefined") return "unsupported";
  if (isIOS() && !standalone()) return "ios-needs-icon";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const r = await reg();
  const sub = await r?.pushManager.getSubscription().catch(() => null);
  return sub ? "on" : "off";
}

const b64 = (s: string) => {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export async function pushOn(): Promise<{ ok: boolean; error?: string }> {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return { ok: false, error: "Уведомления запрещены в браузере. Разрешите их в настройках сайта в браузере и попробуйте снова." };
  const r = await reg();
  if (!r) return { ok: false, error: "Браузер не поддерживает уведомления" };
  const k = await api<{ key: string }>("push/");
  if (!k.ok) return { ok: false, error: "Сайт не ответил — попробуйте ещё раз" };
  let sub = await r.pushManager.getSubscription();
  if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(k.data.key) }).catch(() => null);
  if (!sub) return { ok: false, error: "Браузер не дал подписаться на уведомления" };
  const s = await api<{ ok: boolean }>("push/", "POST", { sub: sub.toJSON() });
  if (!s.ok) return { ok: false, error: s.data?.error || "Не получилось включить уведомления" };
  return { ok: true };
}

export async function pushOff(): Promise<void> {
  const r = await reg();
  const sub = await r?.pushManager.getSubscription().catch(() => null);
  if (!sub) return;
  await api("push/", "DELETE", { endpoint: sub.endpoint });
  await sub.unsubscribe().catch(() => {});
}

export const pushTest = () => api<{ ok: boolean; sent: number }>("push/", "POST", { test: true });
