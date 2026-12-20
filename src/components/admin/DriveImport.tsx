"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

/*
  Вкладка «Google Диск»: перенос аудио, видео, фото и текстов из папки «Сайт» на Google Диске.
  1) открыть папке доступ по ссылке и вставить ссылку (сохраняется на сервере);
  2) «Проверить Диск» — что нового нашлось и куда встанет (ничего не меняет);
  3) «Перенести» — с полосой прогресса; можно уйти со страницы, перенос продолжится;
  4) закрыть доступ к папке.
*/
type Status = {
  link: string;
  job: { mode: "plan" | "apply"; started: number; ended?: number; by: string; texts: boolean; exact: boolean; state: "running" | "done" | "failed" | "stopped" | "interrupted" | "idle" } | null;
  progress: {
    mode?: string;
    phase?: string;
    n?: number;
    total?: number;
    name?: string;
    done?: number;
    skipped?: number;
    failed?: number;
    bytes?: number;
    got?: number;
    size?: number;
    folder?: string;
    found?: number;
    finished?: boolean;
    error?: string;
    notes?: string[];
    fresh?: number;
  } | null;
  log: string[];
  plan: { created: number; total: number; fresh: { name: string; work: string; format: string }[]; onSite: number; texts: number; notes: string[] } | null;
};

const MB = (b = 0) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(2)} ГБ` : `${(b / 1024 ** 2).toFixed(1)} МБ`);
const KIND: Record<string, string> = { audio: "аудио", video: "видео", text: "текст", photo: "фото" };
const when = (t: number) => new Date(t).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

export default function DriveImport() {
  const [s, setS] = useState<Status | null>(null);
  const [link, setLink] = useState("");
  const [editLink, setEditLink] = useState(false);
  const [texts, setTexts] = useState(false);
  const [exact, setExact] = useState(true);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [showLog, setShowLog] = useState(false);

  const load = useCallback(async () => {
    const r = await api<Status>("admin/drive/");
    if (r.ok) setS(r.data);
  }, []);
  const running = s?.job?.state === "running";
  useEffect(() => {
    void load();
    const t = setInterval(load, running ? 1500 : 8000);
    return () => clearInterval(t);
  }, [load, running]);

  const cmd = async (body: Record<string, unknown>) => {
    setErr("");
    setBusy(true);
    const r = await api("admin/drive/", "POST", body);
    setBusy(false);
    if (!r.ok) setErr((r.data as { error?: string }).error || "Не получилось");
    await load();
    return r.ok;
  };

  if (!s) return <p className="adm__empty">Загрузка…</p>;
  const p = s.progress;
  const j = s.job;
  const pct = p?.total ? Math.round((((p.n || 1) - 1 + (p.size ? Math.min(1, (p.got || 0) / p.size) : 0)) / p.total) * 100) : 0;
  const applyDone = j?.mode === "apply" && j.state === "done";
  const count = s.plan ? s.plan.fresh.filter((f) => f.format !== "text").length + (texts ? s.plan.texts : 0) : 0;
  const canApply = count > 0 && !running;

  return (
    <section className="cab__sec drive">
      <div className="adm__head">
        <h2 className="cab__h">Перенос с Google Диска</h2>
      </div>
      <ol className="drive__steps">
        <li>
          На Google Диске откройте папку «Сайт» → «Поделиться» → в «Общий доступ» выберите <b>«Все, у кого есть ссылка»</b>, роль <b>«Читатель»</b> → «Готово».
        </li>
        <li>Положите файлы в папки как обычно: папка книги, внутри аудио/видео/тексты; фото к записи — в подпапку «Фото для Записи N». Порядок файлов не важен.</li>
        <li>Нажмите «Проверить Диск», посмотрите, что нашлось, и нажмите «Перенести».</li>
        <li>Когда перенос закончится — верните папке доступ «Ограниченный».</li>
      </ol>

      <div className="drive__box">
        <div className="drive__label">Ссылка на папку «Сайт»</div>
        {s.link && !editLink ? (
          <div className="drive__link">
            <span>Сохранена: {s.link}</span>
            <button className="btn btn--ghost btn--sm" onClick={() => setEditLink(true)} disabled={running}>
              Заменить
            </button>
          </div>
        ) : (
          <form
            className="drive__link"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await cmd({ op: "link", link })) {
                setLink("");
                setEditLink(false);
              }
            }}
          >
            <input type="url" placeholder="https://drive.google.com/drive/folders/…" value={link} onChange={(e) => setLink(e.target.value)} required />
            <button className="btn btn--red btn--sm" disabled={busy}>
              Сохранить
            </button>
            {s.link && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditLink(false)}>
                Отмена
              </button>
            )}
          </form>
        )}
      </div>

      <div className="drive__actions">
        <button className="btn btn--ghost" onClick={() => cmd({ op: "plan" })} disabled={busy || running || !s.link}>
          Проверить Диск
        </button>
        <button className="btn btn--red" onClick={() => cmd({ op: "apply", texts, exact })} disabled={busy || !canApply}>
          Перенести{s.plan ? ` (${count})` : ""}
        </button>
        {running && (
          <button className="btn btn--ghost" onClick={() => confirm("Остановить перенос? Уже перенесённое останется на сайте.") && cmd({ op: "stop" })}>
            Остановить
          </button>
        )}
      </div>
      <div className="drive__opts">
        <label>
          <input type="checkbox" checked={exact} onChange={(e) => setExact(e.target.checked)} disabled={running} /> Ставить длительность точно по файлу (даже если в админке вписана другая)
        </label>
        <label>
          <input type="checkbox" checked={texts} onChange={(e) => setTexts(e.target.checked)} disabled={running} /> Переносить тексты глав из Word (.docx) — только в главы, где текста ещё нет
        </label>
      </div>
      {err && <p className="field__err">{err}</p>}

      {/* ход работы */}
      {running && j && (
        <div className="drive__run">
          {j.mode === "plan" ? (
            <p>
              Читаю папку Диска… {p?.folder ? `«${p.folder}»` : ""} {p?.found ? `— найдено файлов: ${p.found}` : ""}
            </p>
          ) : (
            <>
              <div className="drive__bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${pct}%` }} />
              </div>
              <p>
                <b>
                  {p?.n || 0} из {p?.total || "…"}
                </b>{" "}
                · {pct}% · {p?.name || ""}
                {p?.phase === "download" && p.size ? ` — качаю ${MB(p.got)} из ${MB(p.size)}` : ""}
              </p>
              <p className="drive__muted">
                Перенесено {p?.done || 0}, пропущено {p?.skipped || 0}
                {p?.failed ? `, ошибок ${p.failed}` : ""}. Страницу можно закрыть — перенос продолжится.
              </p>
            </>
          )}
        </div>
      )}

      {j && !running && j.state !== "idle" && (
        <div className={`drive__result drive__result--${j.state}`}>
          {j.mode === "apply" ? (
            j.state === "done" ? (
              <>
                <b>Перенос закончен{j.ended ? ` ${when(j.ended)}` : ""}.</b> Перенесено {p?.done ?? 0}, пропущено {p?.skipped ?? 0}
                {p?.failed ? `, ошибок ${p.failed} — нажмите «Проверить Диск» и «Перенести» ещё раз` : ""}. Объём: {MB(p?.bytes)}.
                <br />
                Не забудьте вернуть папке на Диске доступ «Ограниченный».
              </>
            ) : j.state === "stopped" ? (
              <b>Перенос остановлен. Перенесённое осталось на сайте; «Перенести» продолжит с того же места.</b>
            ) : (
              <b>
                Перенос прервался{p?.error ? `: ${p.error}` : j.state === "interrupted" ? " (сайт обновлялся или перезапускался)" : ""}. Нажмите «Перенести» ещё раз — уже перенесённое пропустится.
              </b>
            )
          ) : j.state === "done" ? (
            <b>Диск проверен{j.ended ? ` ${when(j.ended)}` : ""}.</b>
          ) : (
            <b>Не получилось прочитать Диск{p?.error ? `: ${p.error}` : ""}.</b>
          )}
          {applyDone && !!p?.notes?.length && (
            <ul className="drive__notes">
              {p.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* план */}
      {s.plan && !(running && j?.mode === "plan") && j?.mode === "apply" && s.plan.created < (j.started || 0) ? (
        <p className="drive__muted drive__stale">Чтобы увидеть, что ещё осталось на Диске, нажмите «Проверить Диск».</p>
      ) : s.plan && !(running && j?.mode === "plan") && (
        <div className="drive__plan">
          <div className="drive__label">
            Последняя проверка: {when(s.plan.created)} · всего файлов {s.plan.total}, уже на сайте {s.plan.onSite}, новых {s.plan.fresh.length}
            {s.plan.texts ? ` (из них текстов ${s.plan.texts})` : ""}
          </div>
          {s.plan.fresh.length > 0 ? (
            <ul className="drive__list">
              {s.plan.fresh.slice(0, 300).map((f, i) => (
                <li key={i}>
                  <span className={`drive__kind drive__kind--${f.format}`}>{KIND[f.format] || f.format}</span> {f.name}
                </li>
              ))}
            </ul>
          ) : (
            <p className="drive__muted">Нового на Диске нет — всё уже на сайте.</p>
          )}
          {s.plan.notes.length > 0 && (
            <details className="drive__skip">
              <summary>Заметки проверки: пропущенное и главы без файлов ({s.plan.notes.length})</summary>
              <ul>
                {s.plan.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {s.log.length > 0 && (
        <div className="drive__logwrap">
          <button className="btn btn--ghost btn--sm" onClick={() => setShowLog(!showLog)}>
            {showLog ? "Скрыть подробный журнал" : "Подробный журнал"}
          </button>
          {showLog && <pre className="drive__log">{s.log.join("\n")}</pre>}
        </div>
      )}

      <StorageClean />
    </section>
  );
}

// Хранилище: файлы, на которые сайт больше не ссылается (например, старое видео после замены сжатым) — найти и удалить
type Scan = { total: number; totalBytes: number; count: number; bytes: number; young: number; orphans: { key: string; size: number; t: number }[] };
const gb = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(2)} ГБ` : `${Math.max(1, Math.round(b / 1024 ** 2))} МБ`);
const kindOf = (k: string) => (k.startsWith("video/") ? "видео" : k.startsWith("audio/") ? "аудио" : "фото");
function StorageClean() {
  const [s, setS] = useState<Scan | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const check = async () => {
    setBusy(true);
    setMsg("");
    const r = await api<Scan>("admin/storage/");
    setBusy(false);
    if (r.ok) setS(r.data);
    else setMsg(r.data?.error || "Не получилось проверить хранилище");
  };
  const clean = async () => {
    if (!s || !s.count) return;
    if (!confirm(`Удалить из хранилища ${s.count} неиспользуемых файлов (${gb(s.bytes)})?\n\nНа сайте они нигде не используются. Удаление необратимо.`)) return;
    setBusy(true);
    const r = await api<{ removed: number; bytes: number }>("admin/storage/", "POST", { op: "clean" });
    setBusy(false);
    if (r.ok) {
      setMsg(`Готово: удалено ${r.data.removed} файлов, освобождено ${gb(r.data.bytes)}.`);
      setS(null);
    } else setMsg(r.data?.error || "Не получилось очистить");
  };
  return (
    <div className="drive__box">
      <div className="gifts__h">Хранилище</div>
      <p className="drive__muted">
        Когда вы загружаете новый файл вместо старого (например, сжатое видео), старый остаётся лежать в хранилище. Здесь можно найти такие файлы и
        удалить их. Перед этим нажмите &quot;Сохранить&quot; во всех открытых правках; файлы, загруженные меньше 2 часов назад, не трогаются.
      </p>
      <button className="btn btn--ghost btn--sm" onClick={check} disabled={busy}>
        {busy ? "Проверяю…" : "Проверить хранилище"}
      </button>
      {s && (
        <div className="store__res">
          <p>
            Всего в хранилище файлов: {s.total} ({gb(s.totalBytes)}). Не используются на сайте: <b>{s.count}</b>
            {s.count > 0 ? ` (${gb(s.bytes)})` : ""}.{s.young > 0 ? ` Ещё ${s.young} — загружены недавно, их не трогаем.` : ""}
          </p>
          {s.count > 0 && (
            <>
              <details className="drive__skip">
                <summary>Какие файлы</summary>
                <ul>
                  {s.orphans.map((o) => (
                    <li key={o.key}>
                      {kindOf(o.key)}, {gb(o.size)}, загружен {new Date(o.t).toLocaleString("ru-RU", { timeZone: "Europe/Moscow" })}
                    </li>
                  ))}
                  {s.count > s.orphans.length && <li>…и ещё {s.count - s.orphans.length}</li>}
                </ul>
              </details>
              <button className="btn btn--red btn--sm" onClick={clean} disabled={busy}>
                Удалить неиспользуемые ({gb(s.bytes)})
              </button>
            </>
          )}
        </div>
      )}
      {msg && <p className="drive__muted store__msg">{msg}</p>}
    </div>
  );
}
