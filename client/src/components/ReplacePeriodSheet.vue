<script setup>
import { computed, ref, watch } from 'vue';
import { useAppStore } from '../stores/app';
import SheetModal from './SheetModal.vue';
import ItemChip from './ItemChip.vue';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  period: { type: Object, default: null },
});
const emit = defineEmits(['update:modelValue', 'replaced']);

const store = useAppStore();
const MAX_PER_PERIOD = 3;
const picked = ref([]);
const submitting = ref(false);
const errMsg = ref('');

const template = computed(() => store.periods.find((p) => p.periodKey === props.period?.periodKey));
const isVoid = computed(() => !!props.period?.voided);
const sheetTitle = computed(() => `${isVoid.value ? '重排' : '补上'} ${props.period?.name || '时段'}`);

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return;
    errMsg.value = '';
    // 默认沿用当前这一段已有的项目
    picked.value = (props.period?.items || []).map((i) => i.itemKey);
  }
);

function toggle(itemKey) {
  const cur = picked.value;
  if (!cur.includes(itemKey) && cur.length >= MAX_PER_PERIOD) return;
  picked.value = cur.includes(itemKey) ? cur.filter((k) => k !== itemKey) : [...cur, itemKey];
}

async function submit() {
  if (!picked.value.length || submitting.value) return;
  submitting.value = true;
  errMsg.value = '';
  try {
    // 按 periodKey 补：空段会补建，作废段会换掉项目并解除作废
    await store.fillPeriod(store.todaySchedule.id, props.period.periodKey, picked.value);
    emit('update:modelValue', false);
    emit('replaced');
  } catch (e) {
    errMsg.value = e.message || '补全失败';
  } finally {
    submitting.value = false;
  }
}

function close() {
  if (!submitting.value) emit('update:modelValue', false);
}
</script>

<template>
  <SheetModal
    :model-value="modelValue"
    :title="sheetTitle"
    @request-close="close"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="rp-wrap">
      <header class="rp-head">
        <span class="rp-name">{{ period?.name }}</span>
        <span class="rp-time">{{ period?.start }} – {{ period?.end }}</span>
      </header>

      <p class="rp-tip">
        {{ isVoid ? '这一段已作废，选好项目会替换掉它并恢复正常。' : '这一天这一段还空着，选好项目就补进去。' }}
      </p>

      <div v-if="template?.items.length" class="rp-chips">
        <ItemChip
          v-for="item in template.items"
          :key="item.key"
          :label="item.label"
          :active="picked.includes(item.key)"
          :disabled="picked.length >= MAX_PER_PERIOD && !picked.includes(item.key)"
          @toggle="toggle(item.key)"
        />
      </div>
      <p v-else class="rp-empty">这个时段还没配项目，去设置里加</p>

      <p v-if="errMsg" class="rp-err">{{ errMsg }}</p>
    </div>

    <template #footer>
      <button class="btn btn-primary btn-block" type="button" :disabled="!picked.length || submitting" @click="submit">
        {{ submitting ? '写入中…' : isVoid ? '替换这一段' : '补上这一段' }}
      </button>
    </template>
  </SheetModal>
</template>

<style scoped>
.rp-wrap {
  padding-bottom: var(--sp-2);
}

.rp-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-3);
  margin-bottom: var(--sp-2);
}

.rp-name {
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.rp-time {
  font-size: 12px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}

.rp-tip {
  margin-bottom: var(--sp-4);
  font-size: 12.5px;
  color: var(--text-3);
}

.rp-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}

.rp-empty {
  font-size: 13px;
  color: var(--text-3);
}

.rp-err {
  padding-top: var(--sp-3);
  font-size: 13px;
  color: var(--danger);
}
</style>
