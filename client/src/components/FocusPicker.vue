<script setup>
import { computed, ref, watch } from 'vue';
import { useAppStore } from '../stores/app';
import SheetModal from './SheetModal.vue';
import Icon from './Icon.vue';
import { fmtDuration } from '../utils/format';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
});

const emit = defineEmits(['update:modelValue', 'pick']);

const store = useAppStore();
const keyword = ref('');

watch(
  () => props.modelValue,
  (open) => {
    if (open) keyword.value = '';
  }
);

const items = computed(() => store.focus.items);

const groups = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (kw) {
    const hit = items.value.filter((i) => i.label.toLowerCase().includes(kw));
    return hit.length ? [{ key: 'hit', title: `匹配 ${hit.length} 项`, list: hit }] : [];
  }
  return [
    { key: 'pin', title: '置顶', list: items.value.filter((i) => i.pinned) },
    { key: 'all', title: '全部', list: items.value.filter((i) => !i.pinned) },
  ].filter((g) => g.list.length);
});

function statText(item) {
  if (!item.times) return '还没练过';
  return `${fmtDuration(item.totalSeconds)} · ${item.times} 次`;
}

async function togglePin(item) {
  await store.pinFocus(item.id, !item.pinned);
}

function choose(item) {
  emit('pick', item);
  emit('update:modelValue', false);
}

function close() {
  emit('update:modelValue', false);
}
</script>

<template>
  <SheetModal
    :model-value="modelValue"
    title="选择项目"
    @request-close="close"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <p class="fz-sub">共 {{ items.length }} 项 · 点星标可置顶到首页</p>

    <label class="fz-search">
      <Icon name="search" :size="15" />
      <input v-model="keyword" type="text" placeholder="搜索项目" enterkeyhint="search" />
      <button v-if="keyword" class="fz-clear" type="button" aria-label="清空" @click="keyword = ''">
        <Icon name="close" :size="13" />
      </button>
    </label>

    <p v-if="!groups.length" class="fz-empty">没有匹配的项目</p>

    <section v-for="g in groups" :key="g.key" class="fz-group">
      <h3 class="fz-group-title">{{ g.title }}</h3>
      <button v-for="item in g.list" :key="item.id" class="fz-row" type="button" @click="choose(item)">
        <span class="fz-row-name">{{ item.label }}</span>
        <span class="fz-row-stat">{{ statText(item) }}</span>
        <span
          class="fz-row-star"
          :class="{ on: item.pinned }"
          role="button"
          tabindex="0"
          :aria-label="item.pinned ? `取消置顶${item.label}` : `置顶${item.label}`"
          @click.stop="togglePin(item)"
          @keydown.enter.stop.prevent="togglePin(item)"
        >
          <Icon name="star" :size="16" :filled="item.pinned" />
        </span>
      </button>
    </section>
  </SheetModal>
</template>

<style scoped>
.fz-sub {
  margin: -6px 0 var(--sp-4);
  font-size: 12px;
  color: var(--text-3);
  text-align: center;
}

.fz-search {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  height: 42px;
  padding: 0 var(--sp-3);
  border-radius: 12px;
  background: var(--bg-soft);
  color: var(--text-3);
}

.fz-search input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  font-size: 14px;
  color: var(--text);
}

.fz-search input::placeholder {
  color: var(--text-3);
}

.fz-clear {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  color: var(--text-3);
}

.fz-group {
  margin: 30px 0 0;
}

.fz-group:first-of-type {
  margin-top: 18px;
}

.fz-group-title {
  margin-bottom: 8px;
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.12em;
  color: var(--text-3);
}

.fz-row {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  width: 100%;
  padding: 21px 2px;
  border-bottom: 1px solid var(--line);
  text-align: left;
}

.fz-row:last-child {
  border-bottom: 0;
}

.fz-row-name {
  font-size: 14px;
  font-weight: 500;
  color: var(--text);
}

.fz-row-stat {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.02em;
  color: var(--text-3);
  white-space: nowrap;
}

.fz-row-star {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  flex: none;
  color: var(--line-strong);
  cursor: pointer;
}

.fz-row-star.on {
  color: var(--accent);
}

.fz-empty {
  padding: var(--sp-8) 0;
  font-size: 13px;
  color: var(--text-3);
  text-align: center;
}

:root[data-theme='paper'] .fz-search {
  border-radius: 2px;
}

:root[data-theme='paper'] .fz-row-star {
  color: var(--line-strong);
}
</style>
