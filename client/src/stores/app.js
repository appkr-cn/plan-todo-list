import { defineStore } from 'pinia';
import { api } from '../api';

const THEMES = ['bento', 'dark', 'yahai', 'paper'];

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
    theme: THEMES.includes(localStorage.getItem('ptl.theme'))
      ? localStorage.getItem('ptl.theme')
      : 'bento',
  }),

  getters: {
    monthMap: (s) => Object.fromEntries(s.month.map((m) => [m.date, m])),
  },

  actions: {
    setTheme(theme) {
      this.theme = THEMES.includes(theme) ? theme : 'bento';
      document.documentElement.dataset.theme = this.theme;
      localStorage.setItem('ptl.theme', this.theme);
    },

    async bootstrap() {
      const data = await api.bootstrap();
      this.today = data.today;
      this.group = data.group;
      this.periods = data.periods;
      this.items = data.items;
      this.todaySchedule = data.todaySchedule;
      this.month = data.month;
      this.ready = true;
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
    },

    async clearAll() {
      await api.clearAll();
      await this.bootstrap();
      await this.loadRecords();
    },

    async restoreSeed() {
      const res = await api.restoreSeed();
      await this.bootstrap();
      await this.loadRecords();
      return res;
    },
  },
});
