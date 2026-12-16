import { db, newId, nowISO, fmtDate, getMeta, setMeta } from './db.js';
import { HttpError, createSchedule, updateSchedule, archiveSchedule, getScheduleByDate, savePeriods, getPeriods } from './services.js';

const SEED_ITEMS = [
  ['morning_exercise', '锻炼'],
  ['breakfast', '吃早饭'],
  ['baduanjin', '八段锦'],
  ['zhanzhuang', '站桩'],
  ['deep_work', '专注工作'],
  ['water', '喝水'],
  ['stretch', '拉伸'],
  ['lunch', '午饭'],
  ['nap', '午休'],
  ['focus', '深度工作'],
  ['walk', '散步'],
  ['review', '复盘'],
  ['dinner', '晚饭'],
  ['reading', '阅读'],
  ['footbath', '泡脚'],
  ['journal', '写日记'],
];

const SEED_PERIODS = [
  { periodKey: 'morning', name: '早上', start: '05:00', end: '07:30', itemKeys: ['morning_exercise', 'breakfast', 'baduanjin', 'zhanzhuang'] },
  { periodKey: 'forenoon', name: '上午', start: '07:30', end: '12:00', itemKeys: ['deep_work', 'water', 'stretch'] },
  { periodKey: 'noon', name: '中午', start: '12:00', end: '14:00', itemKeys: ['lunch', 'nap'] },
  { periodKey: 'afternoon', name: '下午', start: '14:00', end: '18:00', itemKeys: ['focus', 'walk', 'review'] },
  { periodKey: 'evening', name: '晚上', start: '18:00', end: '22:00', itemKeys: ['dinner', 'reading', 'footbath', 'journal'] },
];

const DAY_SELECTIONS = [
  { morning: ['morning_exercise', 'breakfast'], forenoon: ['deep_work', 'water'], noon: ['lunch'], afternoon: ['focus', 'walk'], evening: ['dinner', 'reading'] },
  { morning: ['baduanjin', 'breakfast'], forenoon: ['deep_work'], noon: ['lunch', 'nap'], afternoon: ['walk'], evening: ['dinner', 'footbath'] },
  { morning: ['zhanzhuang', 'breakfast'], forenoon: ['deep_work', 'stretch'], noon: ['lunch'], afternoon: ['focus'], evening: ['reading', 'journal'] },
];

const DAY_PLAN = [
  { offset: -7, ratio: 1 },
  { offset: -6, ratio: 0.5 },
  { offset: -5, ratio: 1 },
  { offset: -4, ratio: 0 },
  { offset: -3, ratio: 1 },
  { offset: -2, ratio: 0.6 },
  { offset: -1, ratio: 1 },
];

const dayOffset = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return fmtDate(d);
};

function insertMissingItems() {
  SEED_ITEMS.forEach(([key, label], i) => {
    if (db.prepare('SELECT 1 FROM items WHERE item_key = ?').get(key)) return;
    const ts = nowISO();
    db.prepare(
      'INSERT INTO items (id, item_key, label, source, sort, created_at, updated_at) VALUES (?,?,?,?,?,?,?)'
    ).run(newId(), key, label, 'seed', i, ts, ts);
  });
}

function insertMissingPeriods() {
  const has = db.prepare('SELECT COUNT(*) c FROM periods').get().c;
  if (has === 0) {
    savePeriods(SEED_PERIODS);
    return;
  }

  // 时段框架还在、但项目绑定被清空时，按示例恢复一次绑定
  const links = db.prepare('SELECT COUNT(*) c FROM period_items').get().c;
  if (links > 0) return;

  const merged = getPeriods().map((p) => ({
    periodKey: p.periodKey,
    name: p.name,
    start: p.start,
    end: p.end,
    itemKeys: (SEED_PERIODS.find((s) => s.periodKey === p.periodKey)?.itemKeys || []).filter((key) =>
      db.prepare('SELECT 1 FROM items WHERE item_key = ?').get(key)
    ),
  }));
  savePeriods(merged);
}

function seedSchedules() {
  let created = 0;
  DAY_PLAN.forEach((plan, idx) => {
    const date = dayOffset(plan.offset);
    // 逐日补齐：已有日程的日期跳过，缺哪天补哪天
    if (getScheduleByDate(date)) return;

    const selections = DAY_SELECTIONS[idx % DAY_SELECTIONS.length];
    const detail = createSchedule({ date, selections, source: 'seed' });
    const all = detail.periods.flatMap((p) => p.items);
    const target = Math.round(all.length * plan.ratio);

    // 按比例顺序勾选，保证渲染结果稳定可预期
    updateSchedule(detail.id, {
      items: all.map((it, i) => ({ id: it.id, done: i < target })),
      notes: detail.periods.map((p, i) => ({
        periodId: p.id,
        note:
          plan.ratio >= 1
            ? ['节奏正常，按计划完成。', '状态不错，专注度高。', '午饭吃得有点晚。', '下午效率最高。', '睡前读了二十页。'][i % 5]
            : plan.ratio > 0
              ? '完成了一部分，剩下的挪到明天。'
              : '',
      })),
    });

    // 示例日程都发生在过去，直接按已结束归档
    archiveSchedule(detail.id, 'auto');
    created += 1;
  });
  return created;
}

const SEED_ONCE_KEY = 'seeded_once';

/** 是否已有用户手动填写的数据（非示例来源的项目/日程/专注记录） */
export function hasUserData() {
  if (db.prepare("SELECT COUNT(*) c FROM items WHERE source != 'seed'").get().c > 0) return true;
  if (db.prepare("SELECT COUNT(*) c FROM schedules WHERE source != 'seed'").get().c > 0) return true;
  if (db.prepare('SELECT COUNT(*) c FROM focus_sessions').get().c > 0) return true;
  return false;
}

/** 首次启动：库里完全没有时段配置时灌入完整示例；清空全部/导入后不再自动回填 */
export function ensureSeed() {
  if (getMeta(SEED_ONCE_KEY)) return false;
  if (db.prepare('SELECT COUNT(*) c FROM periods').get().c > 0) {
    setMeta(SEED_ONCE_KEY, '1');
    return false;
  }
  insertMissingItems();
  insertMissingPeriods();
  seedSchedules();
  setMeta(SEED_ONCE_KEY, '1');
  return true;
}

/** 当前库里是否已经存在示例数据（示例项目或示例日程） */
export function hasSeedData() {
  if (db.prepare("SELECT COUNT(*) c FROM items WHERE source = 'seed'").get().c > 0) return true;
  if (db.prepare("SELECT COUNT(*) c FROM schedules WHERE source = 'seed'").get().c > 0) return true;
  return false;
}

/** 载入示例数据：仅在没有用户手动数据、且尚无示例数据时可用 */
export function loadSeed() {
  if (hasUserData()) throw new HttpError(409, '已有手动数据，不能再载入示例数据');
  if (hasSeedData()) throw new HttpError(409, '已有示例数据，无需重复载入');
  clearSeedData();
  insertMissingItems();
  // 保留用户改过的时段配置，只补回缺失的示例时段
  const existing = getPeriods();
  const missing = SEED_PERIODS.filter((s) => !existing.some((p) => p.periodKey === s.periodKey));
  if (existing.length && missing.length) {
    savePeriods([
      ...existing.map((p) => ({
        periodKey: p.periodKey,
        name: p.name,
        start: p.start,
        end: p.end,
        itemKeys: p.items.map((i) => i.key).filter((k) => db.prepare('SELECT 1 FROM items WHERE item_key = ?').get(k)),
      })),
      ...missing,
    ]);
  }
  insertMissingPeriods();
  const created = seedSchedules();
  setMeta(SEED_ONCE_KEY, '1');
  return { ok: true, created };
}

/** 清空示例数据：只删示例来源的日程与项目，用户自己的数据保留 */
export function clearSeedData() {
  const tx = db.transaction(() => {
    const deletedSchedules = db.prepare("DELETE FROM schedules WHERE source = 'seed'").run().changes;
    const deletedItems = db.prepare("DELETE FROM items WHERE source = 'seed'").run().changes;
    return { deletedSchedules, deletedItems };
  });
  const info = tx();
  return { ok: true, ...info };
}

/** 清除全部数据：日程、项目、时段、专注记录与配置全部清空，回到全新空库 */
export function clearAll() {
  const tx = db.transaction(() => {
    const deleted = db.prepare('DELETE FROM schedules').run().changes;
    db.prepare('DELETE FROM focus_sessions').run();
    db.prepare('DELETE FROM periods').run();
    db.prepare('DELETE FROM items').run();
    db.prepare('DELETE FROM meta').run();
    setMeta(SEED_ONCE_KEY, '1');
    return deleted;
  });
  const deleted = tx();
  return { ok: true, deleted };
}

const BACKUP_TABLES = [
  'meta',
  'items',
  'periods',
  'period_items',
  'schedules',
  'schedule_periods',
  'schedule_items',
  'focus_sessions',
];
const DELETE_ORDER = [
  'schedule_items',
  'schedule_periods',
  'schedules',
  'period_items',
  'focus_sessions',
  'periods',
  'items',
  'meta',
];
const INSERT_ORDER = BACKUP_TABLES;

export function backupData() {
  const data = {};
  for (const t of BACKUP_TABLES) {
    data[t] = db.prepare(`SELECT * FROM ${t}`).all();
  }
  return { app: 'plan-todo-list', format: 1, exportedAt: nowISO(), data };
}

export function importData(payload) {
  const src =
    payload && typeof payload === 'object' && payload.data && typeof payload.data === 'object'
      ? payload.data
      : payload;
  if (!src || typeof src !== 'object' || !Array.isArray(src.items) || !Array.isArray(src.schedules)) {
    throw new HttpError(400, '备份文件格式不正确，请选择本应用导出的备份文件');
  }

  const rowsBy = {};
  for (const t of BACKUP_TABLES) {
    const rows = src[t];
    if (rows !== undefined && !Array.isArray(rows)) {
      throw new HttpError(400, `备份文件格式不正确（${t} 应为列表）`);
    }
    rowsBy[t] = Array.isArray(rows) ? rows : [];
  }

  const tx = db.transaction(() => {
    for (const t of DELETE_ORDER) db.prepare(`DELETE FROM ${t}`).run();
    for (const t of INSERT_ORDER) {
      const rows = rowsBy[t];
      if (!rows.length) continue;
      const cols = db
        .prepare(`PRAGMA table_info(${t})`)
        .all()
        .map((c) => c.name);
      for (const row of rows) {
        if (!row || typeof row !== 'object') continue;
        const keys = cols.filter((c) => Object.prototype.hasOwnProperty.call(row, c));
        if (!keys.length) continue;
        const sql = `INSERT INTO ${t} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`;
        db.prepare(sql).run(...keys.map((k) => row[k]));
      }
    }
  });
  tx();
  setMeta(SEED_ONCE_KEY, '1');
  return { ok: true, counts: Object.fromEntries(BACKUP_TABLES.map((t) => [t, rowsBy[t].length])) };
}
