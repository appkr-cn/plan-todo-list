import { db, newId, nowISO, fmtDate, bumpGroup } from './db.js';
import { createSchedule, updateSchedule, archiveSchedule, getScheduleByDate, savePeriods, getPeriods } from './services.js';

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
  if (db.prepare('SELECT COUNT(*) c FROM schedules').get().c > 0) return 0;

  let created = 0;
  DAY_PLAN.forEach((plan, idx) => {
    const date = dayOffset(plan.offset);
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

/** 首次启动：库里完全没有时段配置时灌入完整示例 */
export function ensureSeed() {
  if (db.prepare('SELECT COUNT(*) c FROM periods').get().c > 0) return false;
  insertMissingItems();
  insertMissingPeriods();
  seedSchedules();
  return true;
}

/** 手动恢复示例：只补缺失部分，不覆盖用户已有数据 */
export function restoreSeed() {
  insertMissingItems();
  insertMissingPeriods();
  const created = seedSchedules();
  return { created };
}

/** 清空全部业务数据，保留五个时段的时间框架，方便用户从零填写 */
export function clearAll() {
  db.transaction(() => {
    db.prepare('DELETE FROM schedules').run();
    db.prepare('DELETE FROM period_items').run();
    db.prepare('DELETE FROM items').run();
  })();
  bumpGroup();
  return { ok: true };
}
