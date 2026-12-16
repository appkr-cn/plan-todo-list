import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fmtDate, currentGroup } from './db.js';
import * as svc from './services.js';
import {
  ensureSeed,
  loadSeed,
  clearSeedData,
  clearAll,
  hasUserData,
  hasSeedData,
  backupData,
  importData,
} from './seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3101;

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

const wrap = (fn) => (req, res, next) => {
  try {
    fn(req, res, next);
  } catch (e) {
    next(e);
  }
};

app.get('/api/health', (req, res) => res.json({ ok: true, today: fmtDate() }));

app.get(
  '/api/bootstrap',
  wrap((req, res) => {
    const today = fmtDate();
    res.json({
      today,
      group: currentGroup(),
      periods: svc.getPeriods(),
      items: svc.getItems(),
      todaySchedule: svc.getScheduleByDate(today),
      month: svc.monthStats(today.slice(0, 7)),
      hasUserData: hasUserData(),
      hasSeedData: hasSeedData(),
    });
  })
);

/* -------------------------------- 时段配置 -------------------------------- */
app.get('/api/periods', wrap((req, res) => res.json(svc.getPeriods())));

app.put(
  '/api/periods',
  wrap((req, res) => {
    const result = svc.savePeriods(req.body?.periods);
    res.json(result);
  })
);

/* --------------------------------- 项目库 -------------------------------- */
app.get('/api/items', wrap((req, res) => res.json(svc.getItems())));
app.post('/api/items', wrap((req, res) => res.status(201).json(svc.createItem(req.body || {}))));
app.put('/api/items/:id', wrap((req, res) => res.json(svc.updateItem(req.params.id, req.body || {}))));
app.delete('/api/items/:id', wrap((req, res) => res.json(svc.deleteItem(req.params.id))));

/* --------------------------------- 日程 --------------------------------- */
app.get('/api/schedules/:date', wrap((req, res) => res.json(svc.getScheduleByDate(req.params.date))));

app.post(
  '/api/schedules',
  wrap((req, res) => {
    const { date, selections } = req.body || {};
    res.status(201).json(svc.createSchedule({ date, selections }));
  })
);

app.patch(
  '/api/schedules/:id',
  wrap((req, res) => {
    const { items, notes } = req.body || {};
    res.json(svc.updateSchedule(req.params.id, { items, notes }));
  })
);

app.post(
  '/api/schedules/:id/archive',
  wrap((req, res) => {
    const mode = ['auto', 'manual', 'complete'].includes(req.body?.mode) ? req.body.mode : 'manual';
    res.json(svc.archiveSchedule(req.params.id, mode));
  })
);

/* 作废：单时段 / 整天 */
app.patch(
  '/api/schedules/:id/periods/:periodId/void',
  wrap((req, res) => {
    res.json(svc.setPeriodVoid(req.params.id, req.params.periodId, !!req.body?.voided));
  })
);

app.patch(
  '/api/schedules/:id/void',
  wrap((req, res) => {
    res.json(svc.setAllVoid(req.params.id, !!req.body?.voided));
  })
);

/* 重排某个作废时段：新的项目清单覆盖旧的 */
app.patch(
  '/api/schedules/:id/periods/:periodId/items',
  wrap((req, res) => {
    res.json(svc.replacePeriodItems(req.params.id, req.params.periodId, req.body?.itemKeys));
  })
);

/* 补全某个时段（含空段/作废段）：按 periodKey 定位，没有就建 */
app.put(
  '/api/schedules/:id/periods/:periodKey/fill',
  wrap((req, res) => {
    res.json(svc.fillPeriodItems(req.params.id, req.params.periodKey, req.body?.itemKeys));
  })
);

/* 全部作废后清场：删掉这份未归档日程 */
app.delete(
  '/api/schedules/:id',
  wrap((req, res) => {
    res.json(svc.deleteSchedule(req.params.id));
  })
);

/* --------------------------------- 历史 --------------------------------- */
app.get('/api/records', wrap((req, res) => res.json(svc.listRecords({ limit: req.query.limit }))));
app.get('/api/records/:id', wrap((req, res) => res.json(svc.getScheduleById(req.params.id))));
app.get('/api/month', wrap((req, res) => res.json(svc.monthStats(req.query.month))));

/* --------------------------------- 专注 --------------------------------- */
app.get('/api/focus/overview', wrap((req, res) => res.json(svc.getFocusOverview())));

app.post(
  '/api/focus/pin',
  wrap((req, res) => {
    const { itemId, pinned, replaceItemId } = req.body || {};
    res.json(svc.setItemPin(itemId, !!pinned, replaceItemId));
  })
);

app.post(
  '/api/focus/sessions',
  wrap((req, res) => {
    const { itemId, seconds, startedAt, endedAt } = req.body || {};
    res.status(201).json(svc.createFocusSession({ itemId, seconds, startedAt, endedAt }));
  })
);

/* --------------------------------- 运维 --------------------------------- */
app.get('/api/admin/backup', wrap((req, res) => res.json(backupData())));
app.post('/api/admin/import', wrap((req, res) => res.json(importData(req.body))));
app.post('/api/admin/seed', wrap((req, res) => res.json(loadSeed())));
app.post('/api/admin/seed/clear', wrap((req, res) => res.json(clearSeedData())));
app.post('/api/admin/clear', wrap((req, res) => res.json(clearAll())));

/* ------------------------------ 生产环境静态托管 ------------------------------ */
const dist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error('[error]', err);
  res.status(status).json({ error: err.message || '服务异常' });
});

ensureSeed();
svc.autoArchive();
setInterval(() => svc.autoArchive(), 60 * 1000);

app.listen(PORT, () => {
  console.log(`[plan-todo] api listening on http://localhost:${PORT}`);
});
