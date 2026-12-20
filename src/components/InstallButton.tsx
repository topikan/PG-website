"use client";

import { useEffect, useState } from "react";
import Modal from "./Modal";
import { IconInstall } from "./Icons";
import { asset } from "@/lib/asset";

/*
  «Ярлык сайта на рабочий стол» (просьба автора). Где браузер умеет ставить сайт сам
  (Chrome, Edge, Яндекс на Android и ПК) — ставим по нажатию. Где не умеет
  (iPhone, Firefox) — показываем короткую инструкцию.
*/
type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: PromptEvent | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as PromptEvent;
  });
  // сервис-воркер: без него Chrome/Яндекс не предлагают установку, и через него придут уведомления о новинках
  if ("serviceWorker" in navigator && window.isSecureContext) {
    const base = (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/";
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => {});
  }
  // сайт открыли — снимаем цифру со значка приложения (её ставит push-уведомление)
  const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
  nav.clearAppBadge?.().catch(() => {});
}

function platform() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|YaBrowser/.test(ua)) return "mac-safari";
  if (/Firefox\//.test(ua)) return "firefox";
  return "desktop";
}

// адрес страницы приложений в браузере: там можно вернуть ярлык удалённой иконки
function appsPage() {
  const ua = navigator.userAgent;
  if (/Edg\//.test(ua)) return "edge://apps";
  if (/YaBrowser/.test(ua)) return "browser://apps";
  return "chrome://apps";
}

// установлена ли уже иконка (браузер не предлагает установку второй раз, даже если ярлык удалили)
async function alreadyInstalled(): Promise<boolean> {
  try {
    const nav = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> };
    const list = nav.getInstalledRelatedApps ? await nav.getInstalledRelatedApps() : [];
    return list.length > 0;
  } catch {
    return false;
  }
}

export default function InstallButton({ className = "", label = "Иконка ПГ на рабочий стол" }: { className?: string; label?: string }) {
  const [help, setHelp] = useState<string | null>(null);
  // wait — ещё не проверили (кнопка невидима, но место держит, чтобы шапка не прыгала)
  const [state, setState] = useState<"wait" | "show" | "hide">("wait");

  useEffect(() => {
    // уже открыт как приложение (с иконки) — кнопка не нужна
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setState(standalone ? "hide" : "show");
    const on = () => setState("hide");
    window.addEventListener("appinstalled", on);
    return () => window.removeEventListener("appinstalled", on);
  }, []);

  if (state === "hide") return null;
  const setInstalled = (v: boolean) => v && setState("hide");

  const click = async () => {
    // браузер мог ещё не успеть сообщить, что сайт можно установить, — даём ему секунду
    if (!deferred && platform() === "desktop")
      await new Promise<void>((ok) => {
        const t = setTimeout(ok, 1200);
        window.addEventListener("beforeinstallprompt", () => (clearTimeout(t), setTimeout(ok, 0)), { once: true });
      });
    if (deferred) {
      await deferred.prompt();
      const r = await deferred.userChoice;
      deferred = null;
      if (r.outcome === "accepted") setInstalled(true);
      return;
    }
    const pl = platform();
    // на ПК окна установки нет — значит, иконка уже установлена (ярлык могли удалить) или браузер не умеет
    if (pl === "desktop") return setHelp((await alreadyInstalled()) ? "installed" : "desktop");
    setHelp(pl);
  };

  return (
    <>
      <button className={`install-btn ${className} ${state === "wait" ? "is-wait" : ""}`} onClick={click} aria-hidden={state === "wait" || undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="install__mark" src={asset("/brand/pg-mark.svg")} alt="" width={22} height={20} />
        <span>{label}</span>
        <IconInstall size={16} />
      </button>
      {help && (
        <Modal title="Иконка ПГ на рабочий стол" onClose={() => setHelp(null)}>
          <div className="howto">
            {help === "ios" && (
              <ol>
                <li>Откройте сайт в Safari.</li>
                <li>
                  Нажмите кнопку &quot;Поделиться&quot; <span className="howto__key">⬆︎</span> внизу экрана.
                </li>
                <li>Выберите &quot;На экран Домой&quot; и нажмите &quot;Добавить&quot;.</li>
              </ol>
            )}
            {help === "android" && (
              <ol>
                <li>Откройте меню браузера — три точки ⋮ справа вверху.</li>
                <li>Выберите &quot;Добавить на главный экран&quot; или &quot;Установить приложение&quot;.</li>
              </ol>
            )}
            {help === "mac-safari" && (
              <ol>
                <li>В меню Safari выберите &quot;Файл&quot; → &quot;Добавить в Dock&quot;.</li>
              </ol>
            )}
            {(help === "installed" || help === "desktop") && (
              <>
                <p className="howto__lead">
                  {help === "installed"
                    ? "Иконка ПГ уже установлена на этом компьютере. Если ярлык удалили с рабочего стола, браузер считает, что приложение осталось, и второй раз установку не предлагает. Вернуть ярлык:"
                    : "Если иконку ПГ уже ставили на этом компьютере и потом удалили ярлык с рабочего стола, браузер считает, что приложение осталось, и второй раз установку не предлагает. Вернуть ярлык:"}
                </p>
                <ol>
                  <li>
                    Скопируйте в адресную строку <span className="howto__key guard-off">{appsPage()}</span> и нажмите Enter.
                  </li>
                  <li>Нажмите правой кнопкой мыши на значок &quot;ПГ&quot; → &quot;Создать ярлыки&quot; → отметьте &quot;Рабочий стол&quot;.</li>
                </ol>
                {help === "desktop" && (
                  <p className="howto__lead">
                    Если иконку здесь ещё не ставили — нажмите значок установки справа в адресной строке браузера или откройте меню браузера → &quot;Установить
                    приложение&quot;.
                  </p>
                )}
              </>
            )}
            {help === "firefox" && (
              <p className="howto__lead">
                Firefox на компьютере не умеет ставить сайты значком на рабочий стол. Откройте сайт в Chrome, Edge или Яндекс Браузере и нажмите
                кнопку ещё раз.
              </p>
            )}
            <p className="howto__note">
              На экране появится значок &quot;ПГ&quot; — сайт будет открываться как отдельное приложение, а на значке будет видно, когда на сайте
              вышло что-то новое.
            </p>
          </div>
        </Modal>
      )}
    </>
  );
}
