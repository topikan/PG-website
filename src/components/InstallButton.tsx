"use client";

import { useEffect, useState } from "react";
import Modal from "./Modal";
import { IconInstall } from "./Icons";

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
}

function platform() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|YaBrowser/.test(ua)) return "mac-safari";
  return "desktop";
}

export default function InstallButton({ className = "", label = "Ярлык на рабочий стол" }: { className?: string; label?: string }) {
  const [help, setHelp] = useState<string | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    // уже открыт как приложение — кнопка не нужна
    if (window.matchMedia("(display-mode: standalone)").matches) setInstalled(true);
    const on = () => setInstalled(true);
    window.addEventListener("appinstalled", on);
    return () => window.removeEventListener("appinstalled", on);
  }, []);

  if (installed) return null;

  const click = async () => {
    if (deferred) {
      await deferred.prompt();
      const r = await deferred.userChoice;
      deferred = null;
      if (r.outcome === "accepted") setInstalled(true);
      return;
    }
    setHelp(platform());
  };

  return (
    <>
      <button className={className} onClick={click}>
        <IconInstall size={18} /> {label}
      </button>
      {help && (
        <Modal title="Ярлык сайта" onClose={() => setHelp(null)}>
          <div className="howto">
            {help === "ios" && (
              <ol>
                <li>Откройте сайт в Safari.</li>
                <li>
                  Нажмите кнопку «Поделиться» <span className="howto__key">⬆︎</span> внизу экрана.
                </li>
                <li>Выберите «На экран «Домой»» и нажмите «Добавить».</li>
              </ol>
            )}
            {help === "android" && (
              <ol>
                <li>Откройте меню браузера — три точки ⋮ справа вверху.</li>
                <li>Выберите «Добавить на главный экран» или «Установить приложение».</li>
              </ol>
            )}
            {help === "mac-safari" && (
              <ol>
                <li>В меню Safari выберите «Файл» → «Добавить в Dock».</li>
              </ol>
            )}
            {help === "desktop" && (
              <ol>
                <li>В Chrome, Edge или Яндекс Браузере нажмите значок установки справа в адресной строке.</li>
                <li>Или откройте меню браузера → «Установить приложение» / «Сохранить и поделиться» → «Установить».</li>
              </ol>
            )}
            <p className="howto__note">На экране появится значок «ПГ» — сайт будет открываться как отдельное приложение.</p>
          </div>
        </Modal>
      )}
    </>
  );
}
