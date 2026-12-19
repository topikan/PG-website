import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./db";

/*
  Перенос с Google Диска из админки: сайт запускает scripts/drive-import.mjs отдельным процессом
  и показывает его ход. Один перенос за раз. Ссылка на папку хранится здесь же, на сервере (её не видно на сайте).
  Если сайт перезапустился во время переноса (например, обновился) — процесс прерывается;
  повторный «Перенести» продолжит: уже перенесённое пропускается.
*/
const DATA = DATA_DIR;
const DIR = path.join(/* turbopackIgnore: true */ DATA, "drive");
const APP = process.env.PG_APP_DIR || "/opt/pg-site/app"; // где лежат scripts/ и node_modules
const F = {
  job: path.join(/* turbopackIgnore: true */ DIR, "job.json"),
  log: path.join(/* turbopackIgnore: true */ DIR, "job.log"),
  progress: path.join(/* turbopackIgnore: true */ DIR, "progress.json"),
  link: path.join(/* turbopackIgnore: true */ DIR, "link.txt"),
  plan: path.join(/* turbopackIgnore: true */ DIR, "drive-plan.json"),
};

type Job = { mode: "plan" | "apply"; started: number; pid: number; by: string; texts?: boolean; exact?: boolean; ended?: number; code?: number | null; stopped?: boolean };

const ensure = () => fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
const readJson = <T>(f: string): T | null => {
  try {
    return JSON.parse(fs.readFileSync(f, "utf8")) as T;
  } catch {
    return null;
  }
};
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

export const LINK_RE = /^https:\/\/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/[A-Za-z0-9_-]{10,}(?:[/?#].*)?$/;

export function saveLink(link: string) {
  ensure();
  fs.writeFileSync(F.link, link.trim(), { mode: 0o600 });
}
export function getLink(): string {
  try {
    return fs.readFileSync(F.link, "utf8").trim();
  } catch {
    return "";
  }
}
// в админке ссылку показываем не целиком
export const maskLink = (l: string) => {
  const id = l.match(/folders\/([A-Za-z0-9_-]+)/)?.[1] || "";
  return id ? `…/folders/${id.slice(0, 4)}…${id.slice(-4)}` : "";
};

export function running(): Job | null {
  const j = readJson<Job>(F.job);
  return j && !j.ended && alive(j.pid) ? j : null;
}

export function start(mode: "plan" | "apply", by: string, opts: { texts?: boolean; exact?: boolean } = {}): { ok: true } | { ok: false; error: string } {
  if (running()) return { ok: false, error: "Перенос уже идёт — дождитесь окончания" };
  const script = path.join(/* turbopackIgnore: true */ APP, "scripts", "drive-import.mjs");
  if (!fs.existsSync(script)) return { ok: false, error: "На сервере не найден скрипт переноса" };
  const link = getLink();
  if (mode === "plan" && !link) return { ok: false, error: "Сначала вставьте ссылку на папку" };
  if (mode === "apply" && !fs.existsSync(F.plan)) return { ok: false, error: "Сначала нажмите «Проверить Диск»" };
  ensure();
  for (const f of [F.progress, F.log]) fs.rmSync(f, { force: true });
  const out = fs.openSync(F.log, "a", 0o600);
  const args = [script, mode, ...(mode === "plan" ? [link] : []), ...(opts.texts ? ["--texts"] : []), ...(opts.exact ? ["--exact-durations"] : [])];
  const child = spawn(process.execPath, ["--no-warnings", ...args], {
    cwd: APP,
    env: { ...process.env, PLAN_DIR: DIR, DRIVE_PROGRESS: F.progress, DRIVE_TMP: path.join(/* turbopackIgnore: true */ process.env.DRIVE_TMP_BASE || "/var/tmp", "pg-import"), PG_DATA_DIR: DATA },
    stdio: ["ignore", out, out],
    detached: true,
  });
  fs.closeSync(out);
  const job: Job = { mode, started: Date.now(), pid: child.pid!, by, ...(opts.texts ? { texts: true } : {}), ...(opts.exact ? { exact: true } : {}) };
  fs.writeFileSync(F.job, JSON.stringify(job), { mode: 0o600 });
  child.on("exit", (code) => {
    const j = readJson<Job>(F.job);
    if (j && j.pid === job.pid) fs.writeFileSync(F.job, JSON.stringify({ ...j, ended: Date.now(), code }), { mode: 0o600 });
  });
  child.unref();
  return { ok: true };
}

export function stop(): boolean {
  const j = running();
  if (!j) return false;
  try {
    process.kill(-j.pid, "SIGTERM"); // вся группа процесса
  } catch {
    try {
      process.kill(j.pid, "SIGTERM");
    } catch {}
  }
  fs.writeFileSync(F.job, JSON.stringify({ ...j, stopped: true }), { mode: 0o600 });
  return true;
}

// строки лога без лишнего: последние 300
function tailLog(): string[] {
  try {
    const t = fs.readFileSync(F.log, "utf8");
    return t
      .replace(/\r/g, "")
      .split("\n")
      .filter((l) => !/ExperimentalWarning|--trace-warnings/.test(l))
      .slice(-300);
  } catch {
    return [];
  }
}

type PlanItem = { name: string; work: string; chapter?: string; ost?: number; format: string; on?: boolean };
export function status() {
  const j = readJson<Job>(F.job);
  const live = !!j && !j.ended && alive(j.pid);
  const state = !j ? "idle" : live ? "running" : j.stopped ? "stopped" : j.ended ? (j.code === 0 ? "done" : "failed") : "interrupted";
  const plan = readJson<{ created: number; items: PlanItem[]; lines?: string[] }>(F.plan);
  return {
    link: maskLink(getLink()),
    job: j ? { mode: j.mode, started: j.started, ended: j.ended, by: j.by, texts: !!j.texts, exact: !!j.exact, state } : null,
    progress: readJson<Record<string, unknown>>(F.progress),
    log: tailLog(),
    plan: plan
      ? {
          created: plan.created,
          total: plan.items.length,
          fresh: plan.items.filter((i) => !i.on).map((i) => ({ name: i.name, work: i.work, format: i.format })),
          onSite: plan.items.filter((i) => i.on).length,
          texts: plan.items.filter((i) => i.format === "text" && !i.on).length,
          notes: (plan.lines || []).filter((l) => /^\s*(\?|·|−)|НЕ НАШЁЛ|без папки/.test(l)).map((l) => l.trim()),
        }
      : null,
  };
}
