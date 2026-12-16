// Смена вкладки без рывков: если начало раздела уехало вверх за экран — возвращаем к нему (а не к верху сайта)
export function keepPanelInView() {
  requestAnimationFrame(() => {
    const main = document.querySelector<HTMLElement>(".cab__main");
    if (!main) return;
    const nav =
      parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue("--nav-h"),
      ) || 64;
    const top = main.getBoundingClientRect().top;
    if (top < nav)
      window.scrollTo({
        top: window.scrollY + top - nav - 16,
        behavior: "instant" as ScrollBehavior,
      });
  });
}
