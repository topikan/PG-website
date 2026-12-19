"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

/*
  «Произведения» (ссылки на /#works) — по просьбе автора: сначала открывается верх главной,
  потом страница плавно доезжает до каталога. Так сайт не «прыгает» по высоте, как при мгновенном переходе к якорю.
*/
const FLAG = "pg-works-scroll";

function smoothToWorks(delay: number) {
  let tries = 0;
  const go = () => {
    const el = document.getElementById("works");
    // ждём, пока каталог появится и успеет отрисоваться (обложки и т. п.)
    if (!el || el.getBoundingClientRect().height < 50) {
      if (tries++ < 40) setTimeout(go, 100);
      return;
    }
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  setTimeout(go, delay);
}

export default function WorksScroll() {
  const router = useRouter();
  const pathname = usePathname();

  // клик по любой ссылке «/#works» на сайте
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank") return;
      const href = a.getAttribute("href") || "";
      if (href !== "/#works") return;
      e.preventDefault();
      if (location.pathname === "/") {
        history.replaceState(null, "", "/#works");
        smoothToWorks(0);
        return;
      }
      try {
        sessionStorage.setItem(FLAG, "1");
      } catch {}
      router.push("/", { scroll: true }); // сначала — верх главной
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [router]);

  // пришли на главную после такого клика — плавно вниз к каталогу
  useEffect(() => {
    if (pathname !== "/") return;
    let go = false;
    try {
      go = sessionStorage.getItem(FLAG) === "1";
      sessionStorage.removeItem(FLAG);
    } catch {}
    if (!go) return;
    window.scrollTo(0, 0);
    history.replaceState(null, "", "/#works");
    smoothToWorks(450);
  }, [pathname]);

  return null;
}
