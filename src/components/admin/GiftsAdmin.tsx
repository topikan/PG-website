"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

/*
  Подарки подпиской: «первые 10 зарегистрированных» и «Розыгрыш платных подписок».
  Оба включаются здесь — перед запуском сайта, чтобы не попали тестовые аккаунты.
*/
type S = {
  first5: { from: number; given: { nick: string; t: number }[]; left: number };
  roulette: { on: boolean; winner: string | null; month: string | null; next: number; history: { month: string; nick: string | null; t: number }[]; exclude: string };
  mail?: { waiting: number; day: number; month: number; dayLimit: number; reserve: number };
};
const dt = (t: number) => new Date(t).toLocaleString("ru-RU", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" });
const monthName = (k: string) => {
  const [y, m] = k.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("ru-RU", { month: "long", year: "numeric" });
};

export default function GiftsAdmin() {
  const [s, setS] = useState<S | null>(null);
  const [ex, setEx] = useState("");
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const r = await api<S>("admin/gifts/");
    if (r.ok) {
      setS(r.data);
      setEx(r.data.roulette.exclude);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const cmd = async (b: Record<string, unknown>, ok?: string) => {
    const r = await api("admin/gifts/", "POST", b);
    setMsg(r.ok ? ok || "" : (r.data as { error?: string }).error || "Не получилось");
    await load();
  };
  if (!s) return <p className="adm__empty">Загрузка…</p>;
  const f = s.first5;
  const r = s.roulette;
  return (
    <section className="cab__sec gifts">
      <div className="adm__head">
        <h2 className="cab__h">Подарки и розыгрыш</h2>
      </div>

      <div className="drive__box">
        <div className="gifts__h">Месяц подписки первым 10 зарегистрированным</div>
        <p className="drive__muted">
          Включите перед самым запуском: подарок получат первые 10 человек, которые зарегистрируются после этого момента и подтвердят почту. Им придёт письмо. Те, кто
          зарегистрирован раньше (вы, Алиса, тестовые аккаунты), не участвуют.
        </p>
        {f.from ? (
          <>
            <p>
              <b>Включено</b> с {dt(f.from)}. Подарено: {f.given.length} из 10{f.left === 0 ? " — все подарки розданы" : ""}.
            </p>
            {f.given.length > 0 && (
              <ul className="drive__notes">
                {f.given.map((g, i) => (
                  <li key={i}>
                    {g.nick} — {dt(g.t)}
                  </li>
                ))}
              </ul>
            )}
            <button className="btn btn--ghost btn--sm" onClick={() => confirm("Выключить подарок первым 10?") && cmd({ op: "first5-off" })}>
              Выключить
            </button>
          </>
        ) : (
          <button className="btn btn--red btn--sm" onClick={() => confirm("Включить подарок первым 10 зарегистрированным с этой минуты?") && cmd({ op: "first5-on" })}>
            Включить с этой минуты
          </button>
        )}
      </div>

      <div className="drive__box">
        <div className="gifts__h">Розыгрыш платных подписок</div>
        <p className="drive__muted">
          В последний день каждого месяца в 21:00 по Москве сайт случайно выбирает одного зарегистрированного пользователя и дарит ему месяц подписки, победителю
          приходит письмо, а его ник появляется в окошке на сайте. Кто выигрывал за последние 3 месяца, участвует с шансом вдвое меньше. Окошко на сайте видно всегда, а
          розыгрыши начнутся с того месяца, в котором вы включите рулетку.
        </p>
        {r.on ? (
          <>
            <p>
              <b>Включена.</b> Следующий розыгрыш: {dt(r.next)}.
            </p>
            <button className="btn btn--ghost btn--sm" onClick={() => confirm("Выключить рулетку? Окошко на сайте останется.") && cmd({ op: "roulette-off" })}>
              Выключить
            </button>
          </>
        ) : (
          <button className="btn btn--red btn--sm" onClick={() => confirm("Включить рулетку? Первый розыгрыш — в последний день этого месяца в 21:00 по Москве.") && cmd({ op: "roulette-on" })}>
            Включить
          </button>
        )}
        <label className="banform__label gifts__ex">
          Не участвуют в розыгрыше — ники через запятую (вы, Алиса, разработчик)
          <textarea rows={2} value={ex} maxLength={2000} onChange={(e) => setEx(e.target.value)} />
        </label>
        <button className="btn btn--ghost btn--sm" onClick={() => cmd({ op: "exclude", text: ex }, "Сохранено")}>
          Сохранить список
        </button>
        {r.history.length > 0 && (
          <>
            <div className="drive__label" style={{ marginTop: 14 }}>
              Победители
            </div>
            <ul className="drive__notes">
              {r.history.map((h) => (
                <li key={h.month}>
                  {monthName(h.month)}: {h.nick || "участников не было"}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {msg && <p className="drive__muted">{msg}</p>}
      {s.mail && (
        <div className="drive__box">
          <div className="gifts__h">Письма-уведомления</div>
          <p className="drive__muted">
            Сегодня (по UTC) ушло писем: {s.mail.day} из {s.mail.dayLimit}, за месяц: {s.mail.month}. Уведомления о новых главах и конце подписки ждут в очереди: {s.mail.waiting}.
            Уведомления отправляются, пока за сутки ушло меньше {s.mail.dayLimit - s.mail.reserve}: последние {s.mail.reserve} писем берегутся под коды подтверждения и восстановления пароля. Остальное уходит на следующий день.
          </p>
        </div>
      )}
    </section>
  );
}
