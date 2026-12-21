import "server-only";
import fs from "node:fs";
import path from "node:path";
import { getDb, RECEIPT_DIR } from "./db";

/*
  Полное удаление аккаунта (сам человек в кабинете или администратор): почта, ник, аватар, пароль, настройки,
  подписки на книги, лайки, жалобы, заявки об оплате вместе со снимками чеков, устройства для push-уведомлений,
  неотправленные письма. Комментарии остаются без имени ("удалённый пользователь"), чтобы не рвать ветки ответов.
*/
export function eraseUser(id: number) {
  const db = getDb();
  const has = (t: string) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t);
  const receipts = db.prepare("SELECT receipt FROM payments WHERE user_id = ? AND receipt IS NOT NULL").all(id) as { receipt: string }[];
  for (const r of receipts) {
    if (!/^[a-f0-9]{16}\.(webp|jpg|png)$/.test(r.receipt)) continue;
    try {
      fs.unlinkSync(path.join(/* turbopackIgnore: true */ RECEIPT_DIR, r.receipt));
    } catch {}
  }
  if (has("push_subs")) db.prepare("DELETE FROM push_subs WHERE user_id = ?").run(id);
  if (has("mail_queue")) db.prepare("DELETE FROM mail_queue WHERE user_id = ?").run(id);
  if (has("comment_likes")) db.prepare("DELETE FROM comment_likes WHERE who = ?").run(`u${id}`);
  db.prepare("DELETE FROM users WHERE id = ?").run(id);
}
