// «Благодарности». Список автор пришлёт сам — до этого раздел пустой (без выдуманных имён).
export type Thank = { name: string; role: string; text?: string };

export const helpers: Thank[] = [];

// платные подписчики, которые согласились быть в списке (на сервере — из базы)
export const patrons: string[] = [];
