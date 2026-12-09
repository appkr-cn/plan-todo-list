<script setup>
import { onMounted, ref } from 'vue';
import { useAppStore } from '../../stores/app';
import SubHeader from '../../components/SubHeader.vue';

const store = useAppStore();
const draft = ref([]);
const busy = ref(false);
const message = ref('');
const expanded = ref({});

const isExpanded = (key) => !!expanded.value[key];

function toggleExpand(key) {
  expanded.value = { ...expanded.value, [key]: !expanded.value[key] };
}

const boundItems = (period) =>
  period.itemKeys.map((k) => store.items.find((i) => i.key === k)).filter(Boolean);

function cloneDraft() {
  draft.value = store.periods.map((p) => ({
    periodKey: p.periodKey,
    name: p.name,
    start: p.start,
    end: p.end,
    itemKeys: p.items.map((i) => i.key),
  }));
}

onMounted(cloneDraft);

function flash(text) {
  message.value = text;
  clearTimeout(flash.timer);
  flash.timer = setTimeout(() => {
    message.value = '';
  }, 2200);
}

function toggle(period, key) {
  const has = period.itemKeys.includes(key);
  if (!has && period.itemKeys.length >= 10) {
    flash('每个时段最多 10 个项目');
    return;
  }
  period.itemKeys = has ? period.itemKeys.filter((k) => k !== key) : [...period.itemKeys, key];
}

async function save() {
  if (busy.value) return;
  for (const p of draft.value) {
    if (!p.name.trim()) {
      flash('时段名称不能为空');
      return;
    }
    if (!p.start || !p.end || p.start >= p.end) {
      flash(`${p.name} 的时间范围不正确`);
      return;
    }
  }

  busy.value = true;
  try {
    await store.savePeriods(draft.value);
    cloneDraft();
    flash('已保存');
  } catch (e) {
    flash(e.message || '保存失败');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="page page-form">
    <SubHeader title="时段管理" action-text="保存" @action="save" />

    <div v-if="!store.items.length" class="empty">还没有项目，先到项目管理里添加</div>

    <template v-else>
      <section v-for="p in draft" :key="p.periodKey" class="period-edit">
        <div class="period-top">
          <input v-model="p.name" class="name-input" maxlength="8" aria-label="时段名称" />
          <div class="time-range">
            <input v-model="p.start" type="time" class="time-input" />
            <span class="dash">–</span>
            <input v-model="p.end" type="time" class="time-input" />
          </div>
        </div>

        <div class="chips">
          <template v-if="isExpanded(p.periodKey)">
            <button
              v-for="item in store.items"
              :key="item.key"
              class="chip"
              :class="{ active: p.itemKeys.includes(item.key) }"
              type="button"
              @click="toggle(p, item.key)"
            >
              {{ item.label }}
            </button>
          </template>

          <template v-else>
            <button
              v-for="item in boundItems(p)"
              :key="item.key"
              class="chip active"
              type="button"
              @click="toggle(p, item.key)"
            >
              {{ item.label }}
            </button>
          </template>

          <button class="chip-add" type="button" @click="toggleExpand(p.periodKey)">
            {{ isExpanded(p.periodKey) ? '收起' : '＋' }}
          </button>
        </div>

        <p class="count">{{ p.itemKeys.length }} / 10</p>
      </section>
    </template>

    <Transition name="fade">
      <p v-if="message" class="toast">{{ message }}</p>
    </Transition>
  </div>
</template>

<style scoped>
.period-edit {
  padding: var(--sp-4) 0 var(--sp-5);
  border-bottom: 1px solid var(--line);
}

.period-edit:first-of-type {
  border-top: 1px solid var(--line);
}

.period-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  margin-bottom: var(--sp-3);
}

.name-input {
  width: 96px;
  height: 34px;
  padding: 0 var(--sp-3);
  border: 0;
  border-radius: var(--r-xs);
  background: var(--bg-soft);
  font-size: 15px;
  font-weight: 600;
  outline: none;
}

.name-input:focus {
  background: var(--bg-sink);
}

.time-range {
  display: flex;
  align-items: center;
  gap: var(--sp-1);
}

.time-input {
  width: 92px;
  height: 34px;
  padding: 0 var(--sp-2);
  border: 0;
  border-radius: var(--r-xs);
  background: var(--bg-soft);
  font-size: 13px;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
  outline: none;
}

.dash {
  color: var(--text-3);
  font-size: 12px;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}

.chip {
  height: 34px;
  padding: 0 var(--sp-4);
  border-radius: 999px;
  background: var(--bg-soft);
  color: var(--text-2);
  font-size: 13px;
  font-weight: 500;
  transition: background-color 0.16s var(--ease), color 0.16s var(--ease);
}

.chip.active {
  background: var(--accent);
  color: #fff;
}

.chip-add {
  height: 34px;
  min-width: 34px;
  padding: 0 var(--sp-3);
  border-radius: 999px;
  border: 1px dashed var(--line-strong);
  color: var(--text-3);
  font-size: 13px;
  transition: background-color 0.16s var(--ease), color 0.16s var(--ease);
}

.chip-add:hover {
  background: var(--bg-soft);
  color: var(--text-2);
}

.count {
  margin-top: var(--sp-3);
  font-size: 11px;
  color: var(--text-3);
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.toast {
  position: fixed;
  left: 50%;
  bottom: calc(84px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  padding: var(--sp-2) var(--sp-4);
  border-radius: 999px;
  background: rgba(24, 24, 24, 0.9);
  color: #fff;
  font-size: 13px;
  z-index: 60;
}
</style>
