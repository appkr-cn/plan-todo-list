<script setup>
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAppStore } from '../stores/app';
import Icon from '../components/Icon.vue';
import SheetModal from '../components/SheetModal.vue';
import CreateScheduleSheet from '../components/CreateScheduleSheet.vue';
import ReplacePeriodSheet from '../components/ReplacePeriodSheet.vue';
import { dateLabel, parseDate } from '../utils/date';

const store = useAppStore();
const router = useRouter();
const creating = ref(false);
const themeOpen = ref(false);
const replacing = ref(false);
const replaceTarget = ref(null);

const themes = [
  { key: 'bento', label: '便当格' },
  { key: 'dark', label: '暗黑' },
  { key: 'yahai', label: '雅黑' },
  { key: 'paper', label: '纸刊' },
];

const themeIcon = computed(
  () => ({ bento: 'grid', dark: 'moon', yahai: 'layers', paper: 'file' })[store.theme] || 'grid'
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
    </template>

    <CreateScheduleSheet v-model="creating" @created="onCreated" />
    <ReplacePeriodSheet v-model="replacing" :period="replaceTarget" />

    <SheetModal v-model="themeOpen" title="色彩模式" @request-close="themeOpen = false">
      <div class="theme-list">
        <button
          v-for="t in themes"
          :key="t.key"
          class="theme-row"
          :class="{ active: store.theme === t.key }"
          type="button"
          @click="pickTheme(t.key)"
        >
          <span class="swatch" :class="`swatch-${t.key}`" />
          <span class="theme-name">{{ t.label }}</span>
          <Icon v-if="store.theme === t.key" name="check" :size="16" />
        </button>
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
  gap: var(--sp-3);
  min-height: 56px;
  padding: 0 var(--sp-1);
  color: var(--text);
  border-bottom: 1px solid var(--line);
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

.swatch-dark {
  background: #17171a;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.16), inset 10px -10px 14px -6px #7c85f0;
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
  background: var(--text);
  color: #fff;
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
  background: var(--bg-sink);
  color: var(--text);
  cursor: pointer;
  transition: color 0.2s var(--ease), background-color 0.2s var(--ease), transform 0.14s var(--ease);
}

.status-go:active {
  transform: scale(0.94);
}

.status-go.is-done {
  color: var(--accent);
  background: var(--accent-soft);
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
</style>
