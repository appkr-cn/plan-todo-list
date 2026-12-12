import { db, newId, nowISO, currentGroup, bumpGroup, getMeta, setMeta, fmtDate } from './db.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const periodStatus = (total, done) => {
  if (!total) return 'empty';
  if (done >= total) return 'done';
  return done > 0 ? 'partial' : 'todo';
};

/* ---------------------------------- 配置 ---------------------------------- */

export function getItems() {
  return db
    .prepare('SELECT * FROM items ORDER BY pinned DESC, pin_sort ASC, sort ASC, created_at ASC')
    .all()
    .map((r) => ({
      id: r.id,
      key: r.item_key,
      label: r.label,
      source: r.source,
      sort: r.sort,
      pinned: !!r.pinned,
      pinSort: r.pin_sort,
    }));
}

export function getPeriods() {
  const periods = db.prepare('SELECT * FROM periods ORDER BY sort ASC').all();
  const links = db
    .prepare(
      `SELECT pi.period_id, i.item_key, i.label
         FROM period_items pi JOIN items i ON i.id = pi.item_id
        ORDER BY pi.period_id ASC, pi.sort ASC`
    )
    .all();
  const grouped = new Map();
  for (const l of links) {
    if (!grouped.has(l.period_id)) grouped.set(l.period_id, []);
    grouped.get(l.period_id).push({ key: l.item_key, label: l.label });
  }
  return periods.map((p) => ({
    id: p.id,
    periodKey: p.period_key,
    name: p.name,
    start: p.start_time,
    end: p.end_time,
    sort: p.sort,
    source: p.source,
    items: grouped.get(p.id) || [],
  }));
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function savePeriods(input) {
  if (!Array.isArray(input) || input.length === 0) throw new HttpError(400, '时段配置不能为空');

  for (const p of input) {
    if (!p.periodKey) throw new HttpError(400, '时段缺少标识');
    if (!p.name || !String(p.name).trim()) throw new HttpError(400, '时段名称不能为空');
    if (!TIME_RE.test(p.start) || !TIME_RE.test(p.end)) throw new HttpError(400, '时间格式应为 HH:mm');
    if (p.start >= p.end) throw new HttpError(400, `${p.name}的结束时间必须晚于开始时间`);
    if (Array.isArray(p.itemKeys) && p.itemKeys.length > 10)
      throw new HttpError(400, `${p.name}最多绑定 10 个项目`);
  }

  const existing = db.prepare('SELECT id, period_key FROM periods').all();
  const existMap = new Map(existing.map((r) => [r.period_key, r.id]));
  const inputKeys = new Set(input.map((p) => p.periodKey));

  const tx = db.transaction(() => {
    let sort = 0;
    for (const p of input) {
      const keys = Array.isArray(p.itemKeys) ? p.itemKeys : [];
      const itemRows = keys
        .map((k) => db.prepare('SELECT id FROM items WHERE item_key = ?').get(k))
        .filter(Boolean);

      if (existMap.has(p.periodKey)) {
        db.prepare(
          'UPDATE periods SET name = ?, start_time = ?, end_time = ?, sort = ?, updated_at = ? WHERE period_key = ?'
        ).run(String(p.name).trim(), p.start, p.end, sort, nowISO(), p.periodKey);
      } else {
        db.prepare(
          'INSERT INTO periods (id, period_key, name, start_time, end_time, sort, source, updated_at) VALUES (?,?,?,?,?,?,?,?)'
        ).run(newId(), p.periodKey, String(p.name).trim(), p.start, p.end, sort, 'user', nowISO());
      }

      const pid = db.prepare('SELECT id FROM periods WHERE period_key = ?').get(p.periodKey).id;
      db.prepare('DELETE FROM period_items WHERE period_id = ?').run(pid);
      itemRows.forEach((row, i) => {
        db.prepare('INSERT INTO period_items (period_id, item_id, sort) VALUES (?,?,?)').run(pid, row.id, i);
      });
      sort += 1;
    }

    // 删除本轮配置中已移除的时段
    for (const [key, id] of existMap) {
      if (!inputKeys.has(key)) db.prepare('DELETE FROM periods WHERE id = ?').run(id);
    }
  });

  tx();
  bumpGroup();
  return { periods: getPeriods(), group: currentGroup() };
}

/** 自动编号：item_01、item_02…，以库内最大数字为基准顺延，删除后不回收旧号 */
function nextItemKey() {
  const row = db
    .prepare("SELECT COALESCE(MAX(CAST(SUBSTR(item_key, 6) AS INTEGER)), 0) AS m FROM items WHERE item_key GLOB 'item_[0-9]*'")
    .get();
  let seq = Number(row?.m) || 0;
  for (let i = 0; i < 1000; i += 1) {
    seq += 1;
    const key = `item_${String(seq).padStart(2, '0')}`;
    if (!db.prepare('SELECT 1 FROM items WHERE item_key = ?').get(key)) {
      setMeta('item_seq', seq);
      return key;
    }
  }
  throw new HttpError(500, '项目编号生成失败');
}

export function createItem({ label }) {
  if (!label || !String(label).trim()) throw new HttpError(400, '项目名称不能为空');

  const itemKey = nextItemKey();
  const sort = (db.prepare('SELECT COALESCE(MAX(sort), -1) AS m FROM items').get().m || 0) + 1;
  const id = newId();
  const ts = nowISO();
  db.prepare(
    'INSERT INTO items (id, item_key, label, source, sort, created_at, updated_at) VALUES (?,?,?,?,?,?,?)'
  ).run(id, itemKey, String(label).trim(), 'user', sort, ts, ts);
  return getItems().find((i) => i.id === id);
}

export function updateItem(id, { label }) {
  const row = db.prepare('SELECT * FROM items WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, '项目不存在');

  const nextLabel = label !== undefined ? String(label).trim() : row.label;
  if (!nextLabel) throw new HttpError(400, '项目名称不能为空');

  // key 由系统自动分配，创建后不再变更
  db.prepare('UPDATE items SET label = ?, updated_at = ? WHERE id = ?').run(nextLabel, nowISO(), id);
  return getItems().find((i) => i.id === id);
}

export function deleteItem(id) {
  const row = db.prepare('SELECT * FROM items WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, '项目不存在');
  db.prepare('DELETE FROM items WHERE id = ?').run(id);
  bumpGroup();
  return { ok: true };
}

/* --------------------------------- 日程 --------------------------------- */

function buildDetail(row) {
  if (!row) return null;
  const periods = db
    .prepare('SELECT * FROM schedule_periods WHERE schedule_id = ? ORDER BY sort ASC')
    .all(row.id);
  const itemRows = db
    .prepare(
      `SELECT si.* FROM schedule_items si
         JOIN schedule_periods sp ON sp.id = si.schedule_period_id
        WHERE sp.schedule_id = ? ORDER BY si.sort ASC`
    )
    .all(row.id);

  const byPeriod = new Map();
  for (const it of itemRows) {
    if (!byPeriod.has(it.schedule_period_id)) byPeriod.set(it.schedule_period_id, []);
    byPeriod.get(it.schedule_period_id).push({
      id: it.id,
      itemKey: it.item_key,
      label: it.label,
      done: !!it.done,
    });
  }

  let total = 0;
  let done = 0;
  const list = periods.map((p) => {
    const items = byPeriod.get(p.id) || [];
    const pDone = items.filter((i) => i.done).length;
    const voided = !!p.voided;
    // 作废的时段不进当日分母，也不进完成数
    if (!voided) {
      total += items.length;
      done += pDone;
    }
    return {
      id: p.id,
      periodKey: p.period_key,
      groupTag: p.group_tag,
      name: p.name,
      start: p.start_time,
      end: p.end_time,
      note: p.note || '',
      voided,
      voidedAt: p.voided_at || null,
      items,
      status: voided ? 'void' : periodStatus(items.length, pDone),
      progress: { total: items.length, done: pDone },
    };
  });

  return {
    id: row.id,
    date: row.date,
    status: row.status,
    archivedBy: row.archived_by,
    groupTag: row.group_tag,
    source: row.source,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
    periods: list,
    progress: { total, done, status: periodStatus(total, done) },
  };
}

export function getScheduleById(id) {
  return buildDetail(db.prepare('SELECT * FROM schedules WHERE id = ?').get(id));
}

export function getScheduleByDate(date) {
  return buildDetail(db.prepare('SELECT * FROM schedules WHERE date = ?').get(date));
}

export function createSchedule({ date, selections, source = 'user' }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new HttpError(400, '日期格式应为 YYYY-MM-DD');
  if (db.prepare('SELECT 1 FROM schedules WHERE date = ?').get(date)) throw new HttpError(409, '该日期已有日程');

  const periods = getPeriods();
  const group = currentGroup();

  const tx = db.transaction(() => {
    const sid = newId();
    const ts = nowISO();
    db.prepare(
      'INSERT INTO schedules (id, date, status, group_tag, source, created_at, updated_at) VALUES (?,?,?,?,?,?,?)'
    ).run(sid, date, 'active', group, source, ts, ts);

    let order = 0;
    // 每个时段都建一段，没选项目的段留成空票根，保证数据里始终是完整的一天
    for (const p of periods) {
      const wanted = Array.isArray(selections?.[p.periodKey]) ? selections[p.periodKey] : [];
      const picked = p.items.filter((it) => wanted.includes(it.key)).slice(0, 3);

      const pid = newId();
      db.prepare(
        `INSERT INTO schedule_periods
           (id, schedule_id, period_key, group_tag, name, start_time, end_time, sort, note)
         VALUES (?,?,?,?,?,?,?,?, '')`
      ).run(pid, sid, p.periodKey, group, p.name, p.start, p.end, order++);

      picked.forEach((it, i) => {
        db.prepare(
          'INSERT INTO schedule_items (id, schedule_period_id, item_key, label, done, sort) VALUES (?,?,?,?,0,?)'
        ).run(newId(), pid, it.key, it.label, i);
      });
    }
    return sid;
  });

  return getScheduleById(tx());
}

export function updateSchedule(id, { items, notes }) {
  const row = db.prepare('SELECT * FROM schedules WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, '日程不存在');

  const tx = db.transaction(() => {
    if (Array.isArray(items)) {
      for (const it of items) {
        if (!it?.id) continue;
        db.prepare('UPDATE schedule_items SET done = ? WHERE id = ? AND schedule_period_id IN (SELECT id FROM schedule_periods WHERE schedule_id = ?)').run(
          it.done ? 1 : 0,
          it.id,
          id
        );
      }
    }
    if (Array.isArray(notes)) {
      for (const n of notes) {
        if (!n?.periodId) continue;
        db.prepare('UPDATE schedule_periods SET note = ? WHERE id = ? AND schedule_id = ?').run(
          String(n.note ?? ''),
          n.periodId,
          id
        );
      }
    }
    db.prepare('UPDATE schedules SET updated_at = ? WHERE id = ?').run(nowISO(), id);
  });
  tx();
  return getScheduleById(id);
}

/** 作废 / 撤销作废某个时段：作废后该时段不计入当日完成度 */
export function setPeriodVoid(scheduleId, periodId, voided) {
  const row = db
    .prepare('SELECT id FROM schedule_periods WHERE id = ? AND schedule_id = ?')
    .get(periodId, scheduleId);
  if (!row) throw new HttpError(404, '时段不存在');

  if (voided) {
    db.prepare('UPDATE schedule_periods SET voided = 1, voided_at = ? WHERE id = ?').run(nowISO(), periodId);
  } else {
    db.prepare('UPDATE schedule_periods SET voided = 0, voided_at = NULL WHERE id = ?').run(periodId);
  }
  db.prepare('UPDATE schedules SET updated_at = ? WHERE id = ?').run(nowISO(), scheduleId);
  return getScheduleById(scheduleId);
}

/** 整天作废 / 整日撤销 */
export function setAllVoid(scheduleId, voided) {
  const row = db.prepare('SELECT id FROM schedules WHERE id = ?').get(scheduleId);
  if (!row) throw new HttpError(404, '日程不存在');

  if (voided) {
    db.prepare('UPDATE schedule_periods SET voided = 1, voided_at = ? WHERE schedule_id = ?').run(
      nowISO(),
      scheduleId
    );
  } else {
    db.prepare('UPDATE schedule_periods SET voided = 0, voided_at = NULL WHERE schedule_id = ?').run(scheduleId);
  }
  db.prepare('UPDATE schedules SET updated_at = ? WHERE id = ?').run(nowISO(), scheduleId);
  return getScheduleById(scheduleId);
}

/** 重排某个作废时段：用新的项目清单覆盖，作废状态一并清掉 */
export function replacePeriodItems(scheduleId, periodId, itemKeys = []) {
  const sched = db.prepare('SELECT * FROM schedules WHERE id = ?').get(scheduleId);
  if (!sched) throw new HttpError(404, '日程不存在');
  if (sched.status === 'done') throw new HttpError(409, '已归档的日程不能再改');

  const row = db
    .prepare('SELECT * FROM schedule_periods WHERE id = ? AND schedule_id = ?')
    .get(periodId, scheduleId);
  if (!row) throw new HttpError(404, '时段不存在');

  const period = getPeriods().find((p) => p.periodKey === row.period_key);
  const want = Array.isArray(itemKeys) ? itemKeys : [];
  const picked = (period?.items || []).filter((i) => want.includes(i.key)).slice(0, 3);
  if (!picked.length) throw new HttpError(400, '至少选一个项目');

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM schedule_items WHERE schedule_period_id = ?').run(periodId);
    picked.forEach((it, i) => {
      db.prepare(
        'INSERT INTO schedule_items (id, schedule_period_id, item_key, label, done, sort) VALUES (?,?,?,?,0,?)'
      ).run(newId(), periodId, it.key, it.label, i);
    });
    db.prepare("UPDATE schedule_periods SET voided = 0, voided_at = NULL, note = '' WHERE id = ?").run(periodId);
    db.prepare('UPDATE schedules SET updated_at = ? WHERE id = ?').run(nowISO(), scheduleId);
  });
  tx();
  return getScheduleById(scheduleId);
}

/** 按 periodKey 补全一段：库里没有这段就先建，有就把项目换掉并解除作废 */
export function fillPeriodItems(scheduleId, periodKey, itemKeys = []) {
  const sched = db.prepare('SELECT * FROM schedules WHERE id = ?').get(scheduleId);
  if (!sched) throw new HttpError(404, '日程不存在');
  if (sched.status === 'done') throw new HttpError(409, '已归档的日程不能再改');

  const periods = getPeriods();
  const period = periods.find((p) => p.periodKey === periodKey);
  if (!period) throw new HttpError(404, '没有这个时段');

  const want = Array.isArray(itemKeys) ? itemKeys : [];
  const picked = period.items.filter((i) => want.includes(i.key)).slice(0, 3);
  if (!picked.length) throw new HttpError(400, '至少选一个项目');

  const row = db
    .prepare('SELECT * FROM schedule_periods WHERE schedule_id = ? AND period_key = ?')
    .get(scheduleId, periodKey);

  const tx = db.transaction(() => {
    let pid = row?.id;
    if (!pid) {
      pid = newId();
      db.prepare(
        `INSERT INTO schedule_periods
           (id, schedule_id, period_key, group_tag, name, start_time, end_time, sort, note)
         VALUES (?,?,?,?,?,?,?,?, '')`
      ).run(pid, scheduleId, period.periodKey, sched.group_tag, period.name, period.start, period.end, period.sort);
    } else {
      db.prepare('DELETE FROM schedule_items WHERE schedule_period_id = ?').run(pid);
    }
    picked.forEach((it, i) => {
      db.prepare(
        'INSERT INTO schedule_items (id, schedule_period_id, item_key, label, done, sort) VALUES (?,?,?,?,0,?)'
      ).run(newId(), pid, it.key, it.label, i);
    });
    db.prepare("UPDATE schedule_periods SET voided = 0, voided_at = NULL, note = '' WHERE id = ?").run(pid);
    db.prepare('UPDATE schedules SET updated_at = ? WHERE id = ?').run(nowISO(), scheduleId);
  });
  tx();
  return getScheduleById(scheduleId);
}

/** 清场：删掉这份未归档的日程（全部作废后由前端触发） */
export function deleteSchedule(id) {
  const row = db.prepare('SELECT * FROM schedules WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, '日程不存在');
  if (row.status === 'done') throw new HttpError(409, '已归档的日程不能删除');

  const tx = db.transaction(() => {
    db.prepare(
      'DELETE FROM schedule_items WHERE schedule_period_id IN (SELECT id FROM schedule_periods WHERE schedule_id = ?)'
    ).run(id);
    db.prepare('DELETE FROM schedule_periods WHERE schedule_id = ?').run(id);
    db.prepare('DELETE FROM schedules WHERE id = ?').run(id);
  });
  tx();
  return { ok: true, id };
}

export function archiveSchedule(id, mode = 'manual') {
  const row = db.prepare('SELECT * FROM schedules WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, '日程不存在');
  const ts = nowISO();
  db.prepare('UPDATE schedules SET status = ?, archived_by = ?, completed_at = ?, updated_at = ? WHERE id = ?').run(
    'done',
    mode,
    ts,
    ts,
    id
  );
  return getScheduleById(id);
}

/* --------------------------------- 历史 --------------------------------- */

export function listRecords({ limit = 200 } = {}) {
  const rows = db
    .prepare("SELECT * FROM schedules WHERE status = 'done' ORDER BY date DESC LIMIT ?")
    .all(Number(limit) || 200);

  return rows.map((row) => {
    const detail = buildDetail(row);
    return {
      id: detail.id,
      date: detail.date,
      archivedBy: detail.archivedBy,
      completedAt: detail.completedAt,
      progress: detail.progress,
      periods: detail.periods.map((p) => ({
        periodKey: p.periodKey,
        name: p.name,
        status: p.status,
        total: p.progress.total,
        done: p.progress.done,
      })),
    };
  });
}

export function monthStats(month) {
  if (!/^\d{4}-\d{2}$/.test(String(month || ''))) throw new HttpError(400, '月份格式应为 YYYY-MM');
  const rows = db.prepare('SELECT * FROM schedules WHERE date LIKE ? ORDER BY date ASC').all(`${month}-%`);
  return rows.map((row) => {
    const d = buildDetail(row);
    return {
      date: d.date,
      scheduleStatus: d.status,
      status: d.progress.status,
      total: d.progress.total,
      done: d.progress.done,
    };
  });
}

/** 23:55 之后或跨日，自动归档当天未收尾的日程 */
export function autoArchive(now = new Date()) {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const passedCutoff = now.getHours() * 60 + now.getMinutes() >= 23 * 60 + 55;
  const rows = db.prepare("SELECT id, date FROM schedules WHERE status = 'active'").all();
  let count = 0;
  const ts = nowISO();
  for (const r of rows) {
    if (r.date < today || (r.date === today && passedCutoff)) {
      db.prepare("UPDATE schedules SET status = 'done', archived_by = 'auto', completed_at = ?, updated_at = ? WHERE id = ?").run(
        ts,
        ts,
        r.id
      );
      count += 1;
    }
  }
  return count;
}

/* --------------------------------- 专注 --------------------------------- */

/** 首页一排置顶的容量；满了以后顶掉最久没练的那项 */
const PIN_LIMIT = 5; // 宫格一排 5 列，正好填满一行
/** 少于 1 分钟的片段不进统计，避免误点污染数据 */
const MIN_FOCUS_SECONDS = 60;

function weekStart(now = new Date()) {
  const d = new Date(now);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // 周一为起点
  return fmtDate(d);
}

export function getFocusOverview(now = new Date()) {
  const today = fmtDate(now);

  const statRows = db
    .prepare(
      `SELECT COALESCE(item_id, 'label:' || item_label) AS k,
              SUM(seconds) AS total_seconds,
              COUNT(*) AS times,
              MAX(started_at) AS last_at
         FROM focus_sessions
        GROUP BY k`
    )
    .all();
  const stats = new Map(statRows.map((r) => [r.k, r]));

  const todayRow = db
    .prepare('SELECT COUNT(*) AS times, COALESCE(SUM(seconds), 0) AS total FROM focus_sessions WHERE date = ?')
    .get(today);
  const weekRow = db
    .prepare(
      `SELECT COUNT(*) AS times,
              COALESCE(SUM(seconds), 0) AS total,
              COUNT(DISTINCT COALESCE(item_id, item_label)) AS items
         FROM focus_sessions WHERE date >= ?`
    )
    .get(weekStart(now));

  return {
    items: getItems().map((i) => {
      const s = stats.get(i.id);
      return {
        ...i,
        totalSeconds: s ? s.total_seconds : 0,
        times: s ? s.times : 0,
        lastAt: s ? s.last_at : null,
      };
    }),
    today: { seconds: todayRow.total, times: todayRow.times },
    week: { seconds: weekRow.total, times: weekRow.times, items: weekRow.items },
    pinLimit: PIN_LIMIT,
    minSeconds: MIN_FOCUS_SECONDS,
  };
}

export function setItemPin(id, pinned, replaceItemId) {
  const row = db.prepare('SELECT * FROM items WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, '项目不存在');

  if (!pinned) {
    db.prepare('UPDATE items SET pinned = 0, pin_sort = 0, updated_at = ? WHERE id = ?').run(nowISO(), id);
    return getFocusOverview();
  }

  if (row.pinned) return getFocusOverview();

  // 一对一替换：新项目接过指定置顶项的位置，其余置顶的顺序完全不动
  if (replaceItemId && replaceItemId !== id) {
    const from = db.prepare('SELECT * FROM items WHERE id = ? AND pinned = 1').get(replaceItemId);
    if (from) {
      const sort =
        from.pin_sort ||
        (db.prepare('SELECT COALESCE(MAX(pin_sort), 0) AS m FROM items WHERE pinned = 1').get().m || 0) + 1;
      db.prepare('UPDATE items SET pinned = 0, pin_sort = 0, updated_at = ? WHERE id = ?').run(nowISO(), from.id);
      db.prepare('UPDATE items SET pinned = 1, pin_sort = ?, updated_at = ? WHERE id = ?').run(sort, nowISO(), id);
      return getFocusOverview();
    }
  }

  const pinnedCount = db.prepare('SELECT COUNT(*) AS c FROM items WHERE pinned = 1').get().c;
  if (pinnedCount >= PIN_LIMIT) {
    // 满了且没指定替换谁：拒绝，由前端让用户先点一个要换下的项目
    throw new HttpError(409, `置顶已满 ${PIN_LIMIT} 个，请先选择要换下的项目`);
  }

  const nextSort =
    (db.prepare('SELECT COALESCE(MAX(pin_sort), 0) AS m FROM items WHERE pinned = 1').get().m || 0) + 1;
  db.prepare('UPDATE items SET pinned = 1, pin_sort = ?, updated_at = ? WHERE id = ?').run(nextSort, nowISO(), id);

  return getFocusOverview();
}

export function createFocusSession({ itemId, seconds, startedAt, endedAt }) {
  const item = itemId ? db.prepare('SELECT * FROM items WHERE id = ?').get(itemId) : null;
  if (!item) throw new HttpError(404, '项目不存在');

  const sec = Math.round(Number(seconds));
  if (!Number.isFinite(sec) || sec <= 0) throw new HttpError(400, '时长无效');

  if (sec < MIN_FOCUS_SECONDS) {
    return { saved: false, reason: 'too-short', overview: getFocusOverview() };
  }

  const end = endedAt ? new Date(endedAt) : new Date();
  const start = startedAt ? new Date(startedAt) : new Date(end.getTime() - sec * 1000);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new HttpError(400, '时间格式无效');
  }

  db.prepare(
    `INSERT INTO focus_sessions
       (id, item_id, item_label, date, started_at, ended_at, seconds, created_at)
     VALUES (?,?,?,?,?,?,?,?)`
  ).run(newId(), item.id, item.label, fmtDate(start), start.toISOString(), end.toISOString(), sec, nowISO());

  return { saved: true, overview: getFocusOverview() };
}
