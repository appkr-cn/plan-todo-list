import { defineStore } from 'pinia';
import { api } from '../api';

const THEMES = ['bento', 'yahai', 'paper'];

function periodStatus(total, done) {
  if (!total) return 'empty';
  if (done >= total) return 'done';
  return done > 0 ? 'partial' : 'todo';
}

function recompute(schedule) {
  if (!schedule) return schedule;
  let total = 0;
  let done = 0;
  schedule.periods.forEach((p) => {
    const pDone = p.items.filter((i) => i.done).length;
    p.progress = { total: p.items.length, done: pDone };
    p.status = p.voided ? 'void' : periodStatus(p.items.length, pDone);
    if (!p.voided) {
      total += p.items.length;
      done += pDone;
    }
  });
  schedule.progress = { total, done, status: periodStatus(total, done) };
  return schedule;
}

export const useAppStore = defineStore('app', {
  state: () => ({
    ready: false,
    error: '',
    today: '',
    group: '',
    periods: [],
    items: [],
    todaySchedule: null,
    month: [],
    records: [],
    hasUserData: false,
    hasSeedData: false,
    focus: {
      items: [],
      today: { seconds: 0, times: 0 },
      week: { seconds: 0, times: 0, items: 0 },
      pinLimit: 5,
      minSeconds: 60,
    },
    // 计时状态放 store：切到别的页再回来，时长按时间戳续算，不会丢
    focusTimer: { item: null, status: 'idle', base: 0, resumedAt: 0 },
    defaultTheme: THEMES.includes(localStorage.getItem('ptl.defaultTheme'))
      ? localStorage.getItem('ptl.defaultTheme')
      : 'paper',
    theme: THEMES.includes(localStorage.getItem('ptl.theme'))
      ? localStorage.getItem('ptl.theme')
      : 'paper',
  }),

  getters: {
    monthMap: (s) => Object.fromEntries(s.month.map((m) => [m.date, m])),
  },

  actions: {
    setTheme(theme) {
      this.theme = THEMES.includes(theme) ? theme : this.defaultTheme;
      document.documentElement.dataset.theme = this.theme;
      localStorage.setItem('ptl.theme', this.theme);
    },

    setDefaultTheme(theme) {
      if (!THEMES.includes(theme)) return;
      this.defaultTheme = theme;
      localStorage.setItem('ptl.defaultTheme', theme);
      this.setTheme(theme);
    },

    async bootstrap() {
      const data = await api.bootstrap();
      this.today = data.today;
      this.group = data.group;
      this.periods = data.periods;
      this.items = data.items;
      this.todaySchedule = data.todaySchedule;
      this.month = data.month;
      this.hasUserData = !!data.hasUserData;
      this.hasSeedData = !!data.hasSeedData;
      this.ready = true;
      this.loadFocus().catch(() => {});
    },

    async refreshToday() {
      this.todaySchedule = await api.getSchedule(this.today);
    },

    async loadMonth(month) {
      this.month = await api.getMonth(month || this.today.slice(0, 7));
    },

    async createSchedule(date, selections) {
      const schedule = await api.createSchedule(date, selections);
      if (schedule.date === this.today) this.todaySchedule = schedule;
      await this.loadMonth();
      return schedule;
    },

    async toggleItem(scheduleId, itemId, done) {
      const schedule = this.todaySchedule;
      if (!schedule || schedule.id !== scheduleId) return;
      const target = schedule.periods.flatMap((p) => p.items).find((i) => i.id === itemId);
      if (!target) return;
      target.done = done;
      recompute(schedule);

      const saved = await api.patchSchedule(scheduleId, { items: [{ id: itemId, done }] });
      this.todaySchedule = saved;
      this.loadMonth();
    },

    async saveNote(scheduleId, periodId, note) {      const schedule = this.todaySchedule;
      if (!schedule) return;
      const period = schedule.periods.find((p) => p.id === periodId);
      if (period) period.note = note;
      await api.patchSchedule(scheduleId, { notes: [{ periodId, note }] });
    },

    async archive(scheduleId, mode = 'manual') {
      const schedule = await api.archiveSchedule(scheduleId, mode);
      this.todaySchedule = schedule;
      await this.loadMonth();
      await this.loadRecords();
      return schedule;
    },

    async voidPeriod(scheduleId, periodId, voided) {
      const schedule = await api.voidPeriod(scheduleId, periodId, voided);
      if (this.todaySchedule?.id === scheduleId) this.todaySchedule = schedule;
      await this.loadMonth();
      return schedule;
    },

    async voidAll(scheduleId, voided) {
      const schedule = await api.voidAll(scheduleId, voided);
      if (this.todaySchedule?.id === scheduleId) this.todaySchedule = schedule;
      await this.loadMonth();
      return schedule;
    },

    async replacePeriod(scheduleId, periodId, itemKeys) {
      const schedule = await api.replacePeriodItems(scheduleId, periodId, itemKeys);
      if (this.todaySchedule?.id === scheduleId) this.todaySchedule = schedule;
      await this.loadMonth();
      return schedule;
    },

    // 按 periodKey 补一段：空票根和作废段都走这条，库里缺段会自动建
    async fillPeriod(scheduleId, periodKey, itemKeys) {
      const schedule = await api.fillPeriod(scheduleId, periodKey, itemKeys);
      if (this.todaySchedule?.id === scheduleId) this.todaySchedule = schedule;
      await this.loadMonth();
      return schedule;
    },

    async removeToday(scheduleId) {
      await api.deleteSchedule(scheduleId);
      if (this.todaySchedule?.id === scheduleId) this.todaySchedule = null;
      await this.loadMonth();
    },

    async loadRecords() {
      this.records = await api.getRecords();
    },

    async savePeriods(periods) {
      const res = await api.savePeriods(periods);
      this.periods = res.periods;
      this.group = res.group;
      this.items = await api.getItems();
    },

    async addItem(payload) {
      const item = await api.createItem(payload);
      this.items = await api.getItems();
      return item;
    },

    async editItem(id, payload) {
      const item = await api.updateItem(id, payload);
      this.items = await api.getItems();
      this.periods = await api.getPeriods();
      return item;
    },

    async removeItem(id) {
      await api.deleteItem(id);
      this.items = await api.getItems();
      this.periods = await api.getPeriods();
      if (this.focusTimer.item?.id === id) this.resetFocus();
      this.loadFocus().catch(() => {});
    },

    /* ------------------------------- 专注 ------------------------------- */

    async loadFocus() {
      this.focus = await api.getFocusOverview();
    },

    async pinFocus(itemId, pinned, replaceItemId) {
      this.focus = await api.pinFocusItem(itemId, pinned, replaceItemId);
      this.items = await api.getItems();
    },

    startFocus(item) {
      this.focusTimer = { item, status: 'running', base: 0, resumedAt: Date.now() };
    },

    elapsedFocus() {
      const t = this.focusTimer;
      if (!t.item) return 0;
      const live = t.status === 'running' ? (Date.now() - t.resumedAt) / 1000 : 0;
      return Math.max(0, Math.floor(t.base + live));
    },

    pauseFocus() {
      if (this.focusTimer.status !== 'running') return;
      this.focusTimer.base = this.elapsedFocus();
      this.focusTimer.status = 'paused';
    },

    resumeFocus() {
      if (this.focusTimer.status !== 'paused') return;
      this.focusTimer.resumedAt = Date.now();
      this.focusTimer.status = 'running';
    },

    resetFocus() {
      this.focusTimer = { item: null, status: 'idle', base: 0, resumedAt: 0 };
    },

    async finishFocus() {
      const item = this.focusTimer.item;
      if (!item) return { saved: false, reason: 'idle' };

      const seconds = this.elapsedFocus();
      const endedAt = new Date();
      const startedAt = new Date(endedAt.getTime() - seconds * 1000);
      this.resetFocus();

      const res = await api.saveFocusSession({
        itemId: item.id,
        seconds,
        startedAt: startedAt.toISOString(),
        endedAt: endedAt.toISOString(),
      });
      this.focus = res.overview;
      return res;
    },

    async clearAll() {
      await api.clearAll();
      await this.reloadAfterAdmin();
      return { ok: true };
    },

    async clearSeed() {
      const res = await api.clearSeed();
      await this.reloadAfterAdmin();
      return res;
    },

    async loadSeed() {
      const res = await api.loadSeed();
      await this.reloadAfterAdmin();
      return res;
    },

    async importData(payload) {
      const res = await api.importData(payload);
      await this.reloadAfterAdmin();
      return res;
    },

    async fetchBackup() {
      return api.backupData();
    },

    async reloadAfterAdmin() {
      this.resetFocus();
      await this.bootstrap();
      await this.loadRecords();
      this.loadFocus().catch(() => {});
    },
  },
});
