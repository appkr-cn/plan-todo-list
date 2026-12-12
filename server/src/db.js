import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

export const db = new Database(path.join(dataDir, 'plan.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS meta (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  item_key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'user',
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS periods (
  id TEXT PRIMARY KEY,
  period_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'seed',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS period_items (
  period_id TEXT NOT NULL REFERENCES periods(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  sort INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (period_id, item_id)
);

CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',
  archived_by TEXT,
  group_tag TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'user',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS schedule_periods (
  id TEXT PRIMARY KEY,
  schedule_id TEXT NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL,
  group_tag TEXT,
  name TEXT NOT NULL,
  start_time TEXT,
  end_time TEXT,
  sort INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS schedule_items (
  id TEXT PRIMARY KEY,
  schedule_period_id TEXT NOT NULL REFERENCES schedule_periods(id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  label TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_schedule_periods_s ON schedule_periods(schedule_id);
CREATE INDEX IF NOT EXISTS idx_schedule_items_p ON schedule_items(schedule_period_id);
CREATE INDEX IF NOT EXISTS idx_schedules_date ON schedules(date);

/* 专注记录：只存事实，项目删除后靠 item_label 快照保留历史。
   item_id 不设外键，避免删项目时把统计一起带走 */
CREATE TABLE IF NOT EXISTS focus_sessions (
  id TEXT PRIMARY KEY,
  item_id TEXT,
  item_label TEXT NOT NULL,
  date TEXT NOT NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT NOT NULL,
  seconds INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_focus_date ON focus_sessions(date);
CREATE INDEX IF NOT EXISTS idx_focus_item ON focus_sessions(item_id);
`);

/* 专注置顶：老库补列，置顶属于项目库的附加属性 */
const itemCols = db.prepare('PRAGMA table_info(items)').all().map((c) => c.name);
if (!itemCols.includes('pinned')) {
  db.exec('ALTER TABLE items ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0');
}
if (!itemCols.includes('pin_sort')) {
  db.exec('ALTER TABLE items ADD COLUMN pin_sort INTEGER NOT NULL DEFAULT 0');
}

/* 作废：老库补列，票根可以单独作废，作废后不计入当日完成度 */
const spCols = db.prepare('PRAGMA table_info(schedule_periods)').all().map((c) => c.name);if (!spCols.includes('voided')) {
  db.exec('ALTER TABLE schedule_periods ADD COLUMN voided INTEGER NOT NULL DEFAULT 0');
}
if (!spCols.includes('voided_at')) {
  db.exec('ALTER TABLE schedule_periods ADD COLUMN voided_at TEXT');
}

export const newId = () => crypto.randomUUID();
export const nowISO = () => new Date().toISOString();

const pad = (n) => String(n).padStart(2, '0');

export function fmtDate(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function getMeta(k, fallback = null) {
  const row = db.prepare('SELECT v FROM meta WHERE k = ?').get(k);
  return row ? row.v : fallback;
}

export function setMeta(k, v) {
  db.prepare('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(k, String(v));
}

/** 时段配置分组：每次改动配置都会推进版本，历史日程保留旧分组标识 */
export function currentGroup() {
  return getMeta('config_group', 'g1');
}

export function bumpGroup() {
  const cur = currentGroup();
  const n = Number(cur.replace(/^g/, '')) || 1;
  const next = `g${n + 1}`;
  setMeta('config_group', next);
  return next;
}
