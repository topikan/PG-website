// Запускается один раз при старте сервера: розыгрыш подписок и уведомления на почту (раз в минуту)
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startTicker } = await import("./server/gifts");
  startTicker();
  // уведомления на почту: новые главы подписчикам книги, скорый конец подписки
  const { startNotify } = await import("./server/notify");
  startNotify();
  // Telegram-бот: новые комментарии — автору в Telegram
  const { startTelegram } = await import("./server/telegram");
  startTelegram();
  const { startCopyBot } = await import("./server/copyBot");
  startCopyBot();
}
