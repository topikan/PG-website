#!/usr/bin/env node
// Ежедневная копия базы (целостная, без остановки сайта). Хранятся 14 последних копий.
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
const DIR = process.env.PG_DATA_DIR || "/var/lib/pg-site";
const OUT = process.env.PG_BACKUP_DIR || "/var/backups/pg-site";
fs.mkdirSync(OUT, { recursive: true });
const name = `pg-${new Date().toISOString().slice(0, 10)}.db`;
const target = path.join(OUT, name);
if (fs.existsSync(target)) fs.unlinkSync(target);
new DatabaseSync(path.join(DIR, "pg.db")).exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
fs.chmodSync(target, 0o600);
const all = fs.readdirSync(OUT).filter((f) => /^pg-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort();
for (const f of all.slice(0, -14)) fs.unlinkSync(path.join(OUT, f));
console.log(`Копия базы: ${target}`);
