<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useAppStore } from '../stores/app';
import FocusPicker from './FocusPicker.vue';
import Icon from './Icon.vue';
import { fmtClock, fmtDuration } from '../utils/format';

const store = useAppStore();
const picker = ref(false);
const notice = ref('');

const timer = computed(() => store.focusTimer);
const focus = computed(() => store.focus);
const live = computed(() => !!timer.value.item);
const paused = computed(() => timer.value.status === 'paused');
const pinned = computed(() => focus.value.items.filter((i) => i.pinned));

// 计时靠时间戳算，秒数刷新只负责驱动重绘
const pulse = ref(0);
let heartbeat = null;
let noticeTimer = null;

watch(
  live,
  (on) => {
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = null;
    if (on) {
      pulse.value = Date.now();
      heartbeat = setInterval(() => {
        pulse.value = Date.now();
      }, 500);
    }
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  if (heartbeat) clearInterval(heartbeat);
  clearTimeout(noticeTimer);
});

const seconds = computed(() => {
  pulse.value;
  return store.elapsedFocus();
});

const clock = computed(() => fmtClock(seconds.value));

const todayText = computed(() =>
  focus.value.today.seconds ? `今天 ${fmtDuration(focus.value.today.seconds)}` : '今天还没开始'
);

const weekText = computed(() => {
  const w = focus.value.week;
  if (!w.times) return '本周 0 项';
  return `本周 ${w.items} 项 · ${fmtDuration(w.seconds)}`;
});

const itemTotal = computed(() => {
  const id = timer.value.item?.id;
  return id ? focus.value.items.find((i) => i.id === id)?.totalSeconds || 0 : 0;
});

function flash(text) {
  notice.value = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    notice.value = '';
  }, 3200);
}

function begin(item) {
  store.startFocus(item);
}

async function finish() {
  const minMin = Math.round(focus.value.minSeconds / 60);
  const res = await store.finishFocus();
  if (!res.saved) {
    flash(`不足 ${minMin} 分钟，本次没有计入`);
    return;
  }
  flash('已记入本次专注');
}

function onPick(item) {
  begin(item);
}
</script>

<template>
  <section class="fz-card" :class="{ 'is-live': live }">
    <template v-if="!live">
      <header class="fz-head">
        <span class="fz-kicker">FOCUS</span>
        <span class="fz-title">专注计时</span>
        <span class="fz-today">{{ todayText }}</span>
      </header>

      <div v-if="pinned.length" class="fz-pins">
        <button v-for="item in pinned" :key="item.id" class="fz-pin" type="button" @click="begin(item)">
          {{ item.label }}
        </button>
        <button class="fz-pin fz-pin-add" type="button" aria-label="选择项目" @click="picker = true">
          <Icon name="plus" :size="14" />
        </button>
      </div>

      <button class="fz-start" type="button" @click="picker = true">
        <span class="fz-start-btn">
          <Icon name="play" :size="22" filled />
        </span>
        <span class="fz-start-label">开始专注</span>
      </button>

      <p v-if="notice" class="fz-notice">{{ notice }}</p>

      <div class="fz-foot">
        <span>今日 {{ focus.today.times }} 段</span>
        <span>{{ weekText }}</span>
      </div>
    </template>

    <template v-else>
      <header class="fz-head">
        <span class="fz-kicker">FOCUSING</span>
        <span class="fz-title">{{ timer.item.label }}</span>
        <span class="fz-today">今日第 {{ focus.today.times + 1 }} 段</span>
      </header>

      <div class="fz-clock" :class="{ 'is-paused': paused }">{{ clock }}</div>

      <div class="fz-live-foot">
        <span v-if="notice">{{ notice }}</span>
        <span v-else-if="paused">已暂停，时间不会继续走</span>
        <span v-else>累计 {{ fmtDuration(itemTotal) }}</span>
      </div>

      <div class="fz-actions">
        <button class="fz-round" type="button" @click="paused ? store.resumeFocus() : store.pauseFocus()">
          <span class="fz-round-btn is-pause">
            <Icon :name="paused ? 'play' : 'pause'" :size="22" :filled="paused" />
          </span>
          <span class="fz-round-label">{{ paused ? '继续' : '暂停' }}</span>
        </button>
        <button class="fz-round" type="button" @click="finish">
          <span class="fz-round-btn is-stop">
            <Icon name="stop" :size="19" filled />
          </span>
          <span class="fz-round-label">结束</span>
        </button>
      </div>
    </template>

    <FocusPicker v-model="picker" @pick="onPick" />
  </section>
</template>

<style scoped>
.fz-card {
  margin-top: var(--sp-8);
}

:root:not([data-theme='paper']) .fz-card {
  padding: 18px 20px 16px;
  border-radius: var(--r-md);
  background: var(--bg-card);
}

.fz-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.fz-kicker {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--text-3);
}

.fz-title {
  font-size: 13px;
  font-weight: 500;
  letter-spacing: -0.01em;
  color: var(--text-2);
}

.fz-today {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.02em;
  color: var(--text-3);
  white-space: nowrap;
}

.fz-pins {
  display: flex;
  gap: 8px;
  margin: var(--sp-4) 0;
  overflow-x: auto;
  scrollbar-width: none;
}

.fz-pins::-webkit-scrollbar {
  display: none;
}

.fz-pin {
  flex: none;
  height: 36px;
  padding: 0 15px;
  border-radius: 999px;
  background: var(--bg-soft);
  font-size: 13px;
  font-weight: 500;
  color: var(--text);
  white-space: nowrap;
  transition: background-color 0.16s var(--ease), transform 0.16s var(--ease);
}

.fz-pin:active {
  transform: scale(0.97);
}

.fz-pin-add {
  display: grid;
  place-items: center;
  width: 36px;
  padding: 0;
  border: 1px dashed var(--line-strong);
  background: transparent;
  color: var(--text-3);
}

.fz-start {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 9px;
  margin: var(--sp-5) auto var(--sp-2);
}

.fz-start-btn {
  display: grid;
  place-items: center;
  width: 68px;
  height: 68px;
  border-radius: 999px;
  background: var(--accent);
  color: var(--on-accent);
  transition: transform 0.16s var(--ease);
}

.fz-start:active .fz-start-btn {
  transform: scale(0.95);
}

.fz-start-label {
  font-size: 11px;
  letter-spacing: 0.02em;
  color: var(--text-3);
}

.fz-notice {
  margin-top: var(--sp-3);
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--accent-soft);
  color: var(--accent-ink);
  font-size: 12px;
  line-height: 1.4;
}

.fz-foot {
  display: flex;
  justify-content: space-between;
  margin-top: var(--sp-3);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.02em;
  color: var(--text-3);
}

/* ---------- 就地计时态 ---------- */

.fz-clock {
  margin: var(--sp-4) 0 var(--sp-1);
  font-family: var(--font-mono);
  font-size: 56px;
  font-weight: 600;
  line-height: 1.05;
  letter-spacing: -0.04em;
  font-variant-numeric: tabular-nums;
  color: var(--text);
}

.fz-clock.is-paused {
  color: var(--text-3);
}

.fz-live-foot {
  min-height: 18px;
  font-size: 12px;
  color: var(--text-3);
}

.fz-actions {
  display: flex;
  justify-content: center;
  gap: 22px;
  margin-top: var(--sp-5);
}

.fz-round {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.fz-round-btn {
  display: grid;
  place-items: center;
  width: 60px;
  height: 60px;
  border-radius: 999px;
  transition: transform 0.16s var(--ease);
}

.fz-round:active .fz-round-btn {
  transform: scale(0.95);
}

.is-pause {
  background: var(--bg-soft);
  color: var(--text);
}

.is-stop {
  background: var(--accent);
  color: var(--on-accent);
}

.fz-round-label {
  font-size: 11px;
  letter-spacing: 0.02em;
  color: var(--text-3);
}

/* ---------- 纸刊：细线分节、方角 ---------- */

:root[data-theme='paper'] .fz-card {
  padding-top: var(--sp-5);
  border-top: 1px solid var(--line-strong);
}

:root[data-theme='paper'] .fz-kicker {
  letter-spacing: 0.18em;
}

:root[data-theme='paper'] .fz-pin {
  border-radius: 2px;
}

:root[data-theme='paper'] .fz-start-btn,
:root[data-theme='paper'] .fz-round-btn {
  box-shadow: inset 0 0 0 1px var(--line-strong);
}

:root[data-theme='paper'] .fz-clock {
  font-weight: 500;
  letter-spacing: -0.02em;
}
</style>
