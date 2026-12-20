// Запускается один раз при старте сервера: проверка «Городенской рулетки» раз в минуту
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startTicker } = await import("./server/gifts");
  startTicker();
}
