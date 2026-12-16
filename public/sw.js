/*
  Сервис-воркер сайта Паля Городенского.
  1) Нужен, чтобы браузер разрешил поставить значок ПГ на рабочий стол как приложение.
  2) Показывает уведомления «На сайте вышло новое» — их присылает сервер (push).
  Страницы и файлы не кешируются: всегда свежая версия сайта и никакого скачивания контента.
*/
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// пустой обработчик: всё идёт в сеть как обычно
self.addEventListener("fetch", () => {});

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { body: e.data ? e.data.text() : "" };
  }
  const scope = self.registration.scope;
  const url = typeof d.url === "string" && d.url.startsWith("/") ? new URL(d.url.replace(/^\//, ""), scope).href : scope;
  e.waitUntil(
    Promise.all([
      self.registration.showNotification(d.title || "Паль Городенский", {
        body: d.body || "На сайте вышло новое",
        icon: new URL("icons/icon-192.png", scope).href,
        badge: new URL("icons/icon-192.png", scope).href,
        data: { url },
      }),
      self.navigator.setAppBadge ? self.navigator.setAppBadge(d.count || undefined).catch(() => {}) : null,
    ]),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || self.registration.scope;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) if (c.url.startsWith(self.registration.scope) && "focus" in c) return c.navigate(url).then((w) => (w || c).focus());
      return self.clients.openWindow(url);
    }),
  );
});
