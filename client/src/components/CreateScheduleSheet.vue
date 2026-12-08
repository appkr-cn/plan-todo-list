<script setup>
import { computed, ref, watch } from 'vue';
import { useAppStore } from '../stores/app';
import SheetModal from './SheetModal.vue';
import ItemChip from './ItemChip.vue';

const props = defineProps({ modelValue: { type: Boolean, default: false } });
const emit = defineEmits(['update:modelValue', 'created']);

const store = useAppStore();
const MAX_PER_PERIOD = 3;
const selections = ref({});
const confirming = ref(false);
const submitting = ref(false);
const errMsg = ref('');

const draftKey = computed(() => `plan-draft:${store.today}`);
const total = computed(() => Object.values(selections.value).reduce((sum, keys) => sum + keys.length, 0));

const pickedCount = (periodKey) => (selections.value[periodKey] || []).length;

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return;
    confirming.value = false;
    errMsg.value = '';

    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(draftKey.value) || '{}') || {};
    } catch {
      saved = {};
    }

    const clean = {};
    for (const p of store.periods) {
      const picked = (saved[p.periodKey] || []).filter((k) => p.items.some((i) => i.key === k));
      if (picked.length) clean[p.periodKey] = picked;
    }
    selections.value = clean;
  }
);

watch(
  selections,
  (value) => {
    if (!store.today) return;
    localStorage.setItem(draftKey.value, JSON.stringify(value));
  },
  { deep: true }
);

const isPicked = (periodKey, itemKey) => (selections.value[periodKey] || []).includes(itemKey);

function toggle(periodKey, itemKey) {
  const cur = selections.value[periodKey] || [];
  if (!cur.includes(itemKey) && cur.length >= MAX_PER_PERIOD) return;
  selections.value = {
    ...selections.value,
    [periodKey]: cur.includes(itemKey) ? cur.filter((k) => k !== itemKey) : [...cur, itemKey],
  };
}

function requestClose() {
  if (submitting.value) return;
  if (total.value > 0) {
    confirming.value = true;
    return;
  }
  emit('update:modelValue', false);
}

function keepEditing() {
  confirming.value = false;
}

function closeAnyway() {
  confirming.value = false;
  emit('update:modelValue', false);
}

async function submit() {
  if (!total.value || submitting.value) return;
  submitting.value = true;
  errMsg.value = '';
  try {
    await store.createSchedule(store.today, selections.value);
    localStorage.removeItem(draftKey.value);
    emit('update:modelValue', false);
    emit('created');
  } catch (e) {
    errMsg.value = e.message || '创建失败';
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <SheetModal :model-value="modelValue" title="创建日程" @request-close="requestClose" @update:model-value="$emit('update:modelValue', $event)">
    <div class="picks">
      <section v-for="p in store.periods" :key="p.periodKey" class="pick-group">
        <header class="pick-head">
          <span class="pick-name">{{ p.name }}</span>
          <span class="pick-time">{{ p.start }} – {{ p.end }}</span>
        </header>

        <div v-if="p.items.length" class="pick-chips">
          <ItemChip
            v-for="item in p.items"
            :key="item.key"
            :label="item.label"
            :active="isPicked(p.periodKey, item.key)"
            :disabled="pickedCount(p.periodKey) >= MAX_PER_PERIOD"
            @toggle="toggle(p.periodKey, item.key)"
          />
        </div>
        <p v-else class="pick-empty">暂无项目</p>
        <p v-if="pickedCount(p.periodKey) >= MAX_PER_PERIOD" class="pick-hint">每个时段最多 3 个</p>
      </section>

      <p v-if="errMsg" class="pick-err">{{ errMsg }}</p>
    </div>

    <template #footer>
      <div v-if="confirming" class="confirm">
        <p class="confirm-text">已选内容会保留为草稿</p>
        <div class="confirm-actions">
          <button class="btn btn-ghost" type="button" @click="keepEditing">继续编辑</button>
          <button class="btn btn-primary" type="button" @click="closeAnyway">关闭</button>
        </div>
      </div>

      <button v-else class="btn btn-primary btn-block" type="button" :disabled="!total || submitting" @click="submit">
        {{ submitting ? '生成中…' : '生成当天日程清单' }}
      </button>
    </template>
  </SheetModal>
</template>

<style scoped>
.picks {
  padding-bottom: var(--sp-2);
}

.pick-group {
  padding: var(--sp-4) 0;
  border-bottom: 1px solid var(--line);
}

.pick-group:last-of-type {
  border-bottom: 0;
}

.pick-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-3);
  margin-bottom: var(--sp-3);
}

.pick-name {
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.pick-time {
  font-size: 12px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}

.pick-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}

.pick-empty {
  font-size: 13px;
  color: var(--text-3);
}

.pick-hint {
  margin-top: 8px;
  font-size: 11.5px;
  color: var(--text-3);
  letter-spacing: 0.02em;
}

.pick-err {
  padding-top: var(--sp-3);
  font-size: 13px;
  color: var(--danger);
}

.confirm {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}

.confirm-text {
  font-size: 14px;
  color: var(--text-2);
  text-align: center;
}

.confirm-actions {
  display: flex;
  gap: var(--sp-3);
}

.confirm-actions .btn {
  flex: 1;
}

.confirm-actions .btn-ghost {
  border: 1px solid var(--line);
}
</style>
