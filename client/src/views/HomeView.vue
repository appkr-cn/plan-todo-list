<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAppStore } from '../stores/app';
import AnimatedNumber from '../components/AnimatedNumber.vue';
import Icon from '../components/Icon.vue';
import SheetModal from '../components/SheetModal.vue';
import CreateScheduleSheet from '../components/CreateScheduleSheet.vue';
import ReplacePeriodSheet from '../components/ReplacePeriodSheet.vue';
import FocusCard from '../components/FocusCard.vue';
import { dateLabel, parseDate } from '../utils/date';

const store = useAppStore();
const router = useRouter();
const creating = ref(false);
const themeOpen = ref(false);
const replacing = ref(false);
const replaceTarget = ref(null);

const themes = [
  { key: 'bento', label: '晨白' },
  { key: 'yahai', label: '夜墨' },
  { key: 'paper', label: '旧纸' },
];

const themeIcon = computed(
  () => ({ bento: 'grid', yahai: 'layers', paper: 'file' })[store.theme] || 'grid'
);

function pickTheme(key) {
  store.setTheme(key);
  themeOpen.value = false;
}

const todayLabel = computed(() => (store.today ? dateLabel(store.today) : ''));
const allDone = computed(() => store.todaySchedule?.status === 'done');

const blocks = computed(() => {
  const map = {};
  (store.todaySchedule?.periods || []).forEach((p) => {
    map[p.periodKey] = p;
  });
  return store.periods.map((p) => {
    const live = map[p.periodKey] || null;
    return {
      periodKey: p.periodKey,
      name: p.name,
      status: live ? live.status : 'empty',
      // 缺失的段也带上模板信息，点开补全时弹窗要用
      period:
        live || {
          id: null,
          periodKey: p.periodKey,
          name: p.name,
          start: p.start,
          end: p.end,
          items: [],
          voided: false,
          placeholder: true,
        },
    };
  });
});

// 作废的、以及当天没排上的时段都能点开补：点开重排/补上这一段
function onCell(b) {
  if (store.todaySchedule?.status === 'done') return;
  if (b.status !== 'void' && b.status !== 'empty') return;
  if (!b.period) return;
  replaceTarget.value = b.period;
  replacing.value = true;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const month = computed(() => {
  if (!store.today) return { title: '', kicker: '', cells: [] };
  const [year, mon] = store.today.split('-').map(Number);
  const first = new Date(year, mon - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(year, mon, 0).getDate();

  const cells = [];
  for (let i = 0; i < lead; i += 1) cells.push({ key: `b${i}`, blank: true });

  for (let d = 1; d <= days; d += 1) {
    const date = `${year}-${String(mon).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const entry = store.monthMap[date];
    cells.push({
      key: date,
      day: d,
      status: entry ? entry.status : 'empty',
      isToday: date === store.today,
    });
  }

  return { title: `${mon}月`, kicker: `${MONTHS[mon - 1]} ${year}`, cells };
});

function onCreated() {
  router.push('/schedule');
}

/* ---------- 日历下方：连续打卡 / 近 4 周 / 今天还没做 ---------- */

onMounted(() => {
  if (!store.records.length) store.loadRecords().catch(() => {});
});

function shiftDay(date, delta) {
  const d = parseDate(date);
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const recordMap = computed(() => Object.fromEntries(store.records.map((r) => [r.date, r])));

// 某天的完成情况：今天取实时日程，历史取归档记录，没有日程返回 null
function dayProgress(date) {
  if (date === store.today) {
    const s = store.todaySchedule;
    return s ? { done: s.progress.done, total: s.progress.total } : null;
  }
  const r = recordMap.value[date];
  return r ? { done: r.progress.done, total: r.progress.total } : null;
}

const recent = computed(() => {
  if (!store.today) return [];
  const out = [];
  for (let i = 27; i >= 0; i -= 1) {
    const date = shiftDay(store.today, -i);
    const p = dayProgress(date);
    const ratio = p && p.total ? p.done / p.total : 0;
    const level = !p ? 'none' : p.done === 0 ? 'zero' : ratio >= 1 ? 'full' : 'part';
    out.push({ date, level, isToday: date === store.today });
  }
  return out;
});

const streak = computed(() => {
  if (!store.today) return { current: 0, best: 0 };
  const has = (date) => {
    const p = dayProgress(date);
    return !!(p && p.done > 0);
  };

  let current = 0;
  let cursor = has(store.today) ? store.today : shiftDay(store.today, -1);
  while (has(cursor)) {
    current += 1;
    cursor = shiftDay(cursor, -1);
  }

  let best = current;
  let run = 0;
  let prev = null;
  for (const date of Object.keys(recordMap.value).sort()) {
    if (recordMap.value[date].progress.done > 0) {
      run = prev && shiftDay(prev, 1) === date ? run + 1 : 1;
      if (run > best) best = run;
      prev = date;
    } else {
      run = 0;
      prev = null;
    }
  }

  return { current, best };
});

const week = computed(() => {
  let done = 0;
  let total = 0;
  for (let i = 6; i >= 0; i -= 1) {
    const p = dayProgress(shiftDay(store.today, -i));
    if (p) {
      done += p.done;
      total += p.total;
    }
  }
  return { done, total };
});

const recentTotal = computed(() => {
  let done = 0;
  let total = 0;
  for (const d of recent.value) {
    const p = dayProgress(d.date);
    if (p) {
      done += p.done;
      total += p.total;
    }
  }
  return { done, total };
});
</script>

<template>
  <div class="page home">
    <div v-if="!store.ready" class="sk-stack home-sk">
      <div class="sk" style="height: 30px; width: 62%" />
      <div class="sk" style="height: 54px" />
      <div class="sk" style="height: 300px; margin-top: 12px" />
    </div>

    <template v-else>
      <header class="home-head">
        <h1 class="home-title">{{ todayLabel }}</h1>
        <button
          class="theme-toggle"
          type="button"
          aria-label="切换色彩模式"
          @click="themeOpen = true"
        >
          <Icon :name="themeIcon" :size="16" />
        </button>
      </header>

      <button v-if="!store.todaySchedule" class="create-bar" type="button" @click="creating = true">
        <Icon name="plus" :size="18" />
        创建日程
      </button>

      <div v-else class="status-bar">
        <span class="status-cells">
          <button
            v-for="b in blocks"
            :key="b.periodKey"
            class="cell"
            :class="`is-${b.status}`"
            type="button"
            :disabled="!((b.status === 'void' || b.status === 'empty') && !allDone)"
            :aria-label="b.status === 'void' ? `重排${b.name}` : b.status === 'empty' ? `补上${b.name}` : b.name"
            @click="onCell(b)"
          >
            {{ b.name }}
          </button>
        </span>
        <button
          class="status-go"
          :class="{ 'is-done': allDone }"
          type="button"
          aria-label="进入日程"
          @click="router.push('/schedule')"
        >
          <Icon name="play" :size="15" filled />
        </button>
      </div>

      <section class="month">
        <header class="month-head">
          <span class="month-kicker">{{ month.kicker }}</span>
          <span class="month-title">{{ month.title }}</span>
        </header>

        <div class="weekdays">
          <span v-for="w in ['一', '二', '三', '四', '五', '六', '日']" :key="w">{{ w }}</span>
        </div>

        <div class="days">
          <div
            v-for="c in month.cells"
            :key="c.key"
            class="day"
            :class="[c.blank ? 'blank' : '', c.status ? `is-${c.status}` : '', { 'is-today': c.isToday }]"
          >
            <template v-if="!c.blank">{{ c.day }}</template>
          </div>
        </div>
      </section>

      <section v-if="recent.length" class="insight streak-card">
        <header class="insight-head">
          <span class="insight-kicker">STREAK</span>
          <span class="insight-title">连续打卡</span>
        </header>

        <div class="streak-row">
          <span class="streak-num"><AnimatedNumber :value="streak.current" /></span>
          <span class="streak-unit">天</span>
          <span class="streak-best">最长 {{ streak.best }} 天 · 本周 {{ week.done }}/{{ week.total }}</span>
        </div>

        <div class="heat" aria-label="近 4 周完成情况">
          <span v-for="d in recent" :key="d.date" class="heat-cell" :class="`lv-${d.level}`" />
        </div>
        <div class="heat-foot">
          <span>近 28 天</span>
          <span>{{ recentTotal.done }} / {{ recentTotal.total }} 项</span>
        </div>
      </section>

      <FocusCard />
    </template>

    <CreateScheduleSheet v-model="creating" @created="onCreated" />
    <ReplacePeriodSheet v-model="replacing" :period="replaceTarget" />

    <SheetModal v-model="themeOpen" title="色彩模式" @request-close="themeOpen = false">
      <div class="theme-list">
        <div
          v-for="t in themes"
          :key="t.key"
          class="theme-row"
          :class="{ active: store.theme === t.key }"
        >
          <button class="theme-main" type="button" @click="pickTheme(t.key)">
            <span class="swatch" :class="`swatch-${t.key}`" />
            <span class="theme-name">{{ t.label }}</span>
            <span v-if="store.defaultTheme === t.key" class="theme-badge">默认</span>
            <Icon v-if="store.theme === t.key" name="check" :size="16" />
          </button>
          <button
            class="theme-star"
            :class="{ on: store.defaultTheme === t.key }"
            type="button"
            :title="store.defaultTheme === t.key ? '已是默认主题' : '设为默认'"
            @click="store.setDefaultTheme(t.key)"
          >
            <Icon name="star" :size="16" :filled="store.defaultTheme === t.key" />
          </button>
        </div>
      </div>
    </SheetModal>
  </div>
</template>

<style scoped>
.home-head {
  position: relative;
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: var(--sp-3);
  margin-bottom: var(--sp-6);
  text-align: center;
}

.theme-toggle {
  position: absolute;
  right: 0;
  bottom: -3px;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 999px;
  background: var(--bg-soft);
  color: var(--text-2);
  transition: background-color 0.18s var(--ease), color 0.18s var(--ease), transform 0.18s var(--ease);
}

.theme-toggle:active {
  transform: scale(0.94);
}

.theme-list {
  display: flex;
  flex-direction: column;
  padding-bottom: var(--sp-4);
}

.theme-row {
  display: flex;
  align-items: center;
  min-height: 56px;
  border-bottom: 1px solid var(--line);
}

.theme-main {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  flex: 1;
  min-height: 56px;
  padding: 0 var(--sp-1);
  color: var(--text);
  text-align: left;
}

.theme-main:active {
  opacity: 0.6;
}

.theme-badge {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--bg-soft);
  color: var(--text-2);
  font-size: 11px;
  line-height: 1.5;
}

.theme-star {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  color: var(--text-3);
  border-radius: 999px;
  transition: color 0.16s var(--ease), transform 0.16s var(--ease);
}

.theme-star.on {
  color: var(--accent);
}

.theme-star:active {
  transform: scale(0.9);
}

.theme-row:last-child {
  border-bottom: 0;
}

.theme-row.active .theme-name {
  font-weight: 600;
}

.swatch {
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: 8px;
}

.swatch-bento {
  background: #ffffff;
  box-shadow: inset 0 0 0 1.5px #2563eb;
}

.swatch-yahai {
  background: #1b1b1e;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18), inset 12px -10px 14px -6px #3dd68c;
}

.swatch-paper {
  background: #fcfcf7;
  box-shadow: inset 0 0 0 1px #111110, inset 11px -11px 0 -2px #d8f24b;
}

.theme-name {
  flex: 1;
  text-align: left;
  font-size: 15px;
}

.home-title {
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.03em;
}

/* 顶部状态区 */
.create-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--sp-2);
  width: 100%;
  height: 56px;
  border-radius: var(--r-md);
  background: var(--accent);
  color: var(--on-accent);
  font-size: 15px;
  font-weight: 500;
  transition: transform 0.16s var(--ease), opacity 0.16s var(--ease);
}

.create-bar:active {
  transform: scale(0.99);
  opacity: 0.92;
}

.status-bar {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  width: 100%;
  padding: var(--sp-1);
  border-radius: var(--r-md);
}

.status-cells {
  display: flex;
  flex: 1;
  gap: 6px;
  min-width: 0;
}

.cell {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 46px;
  border: 0;
  border-radius: var(--r-sm);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  transition: background-color 0.2s var(--ease), color 0.2s var(--ease);
}

.cell:disabled {
  cursor: default;
  color: inherit;
}

.cell.is-empty {
  background: var(--state-empty);
  color: var(--text-3);
}

/* 当天没排上的那一格：空框 + 可点，点开补项目 */
.cell.is-empty:not(:disabled) {
  background: transparent;
  color: var(--text-3);
  border: 1px dashed var(--line-strong);
  cursor: pointer;
}

.cell.is-empty:not(:disabled):active {
  background: var(--bg-soft);
}

.cell.is-todo {
  background: var(--bg-card);
  color: var(--text-2);
  box-shadow: inset 0 0 0 1px var(--line-strong);
}

.cell.is-partial {
  background: var(--state-partial);
  color: var(--text);
}

.cell.is-done {
  background: var(--accent);
  color: #fff;
}

/* 作废的那一格：虚线框 + 淡斜纹 + 划线，可点重排 */
.cell.is-void {
  background-color: transparent;
  background-image: repeating-linear-gradient(
    45deg,
    rgba(17, 17, 16, 0.05) 0 1px,
    transparent 1px 5px
  );
  color: var(--text-3);
  border: 1px dashed var(--line-strong);
  text-decoration: line-through;
  text-decoration-color: rgba(17, 17, 16, 0.35);
  cursor: pointer;
}

.cell.is-void:active {
  background: var(--bg-soft);
}

.status-go {
  display: grid;
  place-items: center;
  flex: none;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: var(--accent);
  color: var(--on-accent);
  cursor: pointer;
  transition: color 0.2s var(--ease), background-color 0.2s var(--ease), transform 0.14s var(--ease);
}

.status-go:active {
  transform: scale(0.94);
}

.status-go.is-done {
  color: var(--accent);
  background: var(--bg-sink);
}

/* 月视图 */
.month {
  margin-top: var(--sp-10);
}

.month-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--sp-4);
}

.month-kicker {
  display: none;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--text-3);
}

.month-title {
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.weekdays {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: var(--sp-1);
  margin-bottom: var(--sp-2);
}

.weekdays span {
  text-align: center;
  font-size: 11px;
  color: var(--text-3);
}

.days {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: var(--sp-2) var(--sp-1);
}

.day {
  display: flex;
  align-items: center;
  justify-content: center;
  justify-self: center;
  width: 34px;
  height: 34px;
  border-radius: var(--r-xs);
  font-size: 12px;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
  transition: background-color 0.2s var(--ease), color 0.2s var(--ease);
}

.day.blank {
  background: transparent;
}

.day.is-todo {
  box-shadow: inset 0 0 0 1px var(--line-strong);
  color: var(--text-2);
}

.day.is-partial {
  background: var(--state-partial);
  color: var(--text);
}

.day.is-done {
  background: var(--accent);
  color: #fff;
}

.day.is-today {
  font-weight: 700;
  color: var(--text);
}

.day.is-done.is-today {
  color: #fff;
}

/* ---------- 日历下方：连续打卡 / 近 4 周 / 今天还没做 ---------- */

.insight {
  margin-top: var(--sp-8);
}

/* 晨白 / 夜墨：概览和待办都用卡收住，和月历卡同一套语言 */
:root:not([data-theme='paper']) .streak-card {
  padding: 18px 20px 16px;
  border-radius: var(--r-md);
  background: var(--bg-card);
}

.insight-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: var(--sp-3);
}

.insight-kicker {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--text-3);
}

.insight-title {
  font-size: 15px;
  font-weight: 500;
  letter-spacing: -0.01em;
  color: var(--text-2);
}

.streak-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.streak-num {
  font-size: 42px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: -0.05em;
  font-variant-numeric: tabular-nums;
}

.streak-unit {
  font-size: 13px;
  color: var(--text-3);
}

.streak-best {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.02em;
  color: var(--text-3);
}

.heat {
  display: grid;
  grid-template-columns: repeat(28, minmax(0, 1fr));
  gap: 4px;
  height: 16px;
  margin-top: var(--sp-5);
}

.heat-cell {
  border-radius: 2px;
}

.lv-none {
  background: var(--bg-soft);
}

.lv-zero {
  background: var(--line-strong);
}

.lv-part {
  background: color-mix(in srgb, var(--accent) 42%, var(--bg-card));
}

.lv-full {
  background: var(--accent);
}

.heat-foot {
  display: flex;
  justify-content: space-between;
  margin-top: var(--sp-2);
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-3);
}

/* 夜墨：没排日程的日子要几乎沉进卡里，只留一道槽 */
:root[data-theme='yahai'] .lv-none {
  background: rgba(255, 255, 255, 0.045);
}

/* 纸刊：细线分节、方角、墨色描边 */
:root[data-theme='paper'] .insight {
  margin-top: var(--sp-8);
  padding-top: var(--sp-5);
  border-top: 1px solid var(--line-strong);
}

:root[data-theme='paper'] .insight-kicker {
  letter-spacing: 0.18em;
}

:root[data-theme='paper'] .streak-num {
  font-weight: 500;
}

:root[data-theme='paper'] .streak-best {
  letter-spacing: 0.04em;
}

:root[data-theme='paper'] .heat-cell {
  border-radius: 0;
}

:root[data-theme='paper'] .lv-none {
  background: transparent;
  box-shadow: inset 0 0 0 1px var(--line-strong);
}

:root[data-theme='paper'] .lv-zero {
  background: var(--line-strong);
}

:root[data-theme='paper'] .lv-full {
  box-shadow: inset 0 0 0 1px rgba(17, 17, 16, 0.45);
}
</style>
