<script setup>
import { computed, ref, watch } from 'vue';
import { useAppStore } from '../stores/app';
import SheetModal from './SheetModal.vue';
import Icon from './Icon.vue';
import { fmtCompact } from '../utils/format';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
});

const emit = defineEmits(['update:modelValue', 'pick']);

const store = useAppStore();
const keyword = ref('');
const editing = ref(false);
const notice = ref('');
/** 编辑态下选中的「要被换下」的置顶项 */
const swapSource = ref(null);

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      keyword.value = '';
      editing.value = false;
      notice.value = '';
      swapSource.value = null;
    }
  }
);

watch(editing, (on) => {
  if (!on) {
    swapSource.value = null;
    notice.value = '';
  }
});

watch(keyword, () => {
  notice.value = '';
});

const items = computed(() => store.focus.items);
const pinLimit = computed(() => store.focus.pinLimit);

const keywordHit = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return null;
  return items.value.filter((i) => i.label.toLowerCase().includes(kw));
});

const pinnedList = computed(() => items.value.filter((i) => i.pinned));
const restList = computed(() => items.value.filter((i) => !i.pinned));

// 编辑态也保留「置顶」在顶上，避免分组消失；搜索结果单独成组
const sections = computed(() => {
  if (keywordHit.value) {
    return keywordHit.value.length
      ? [{ key: 'hit', title: `匹配 ${keywordHit.value.length} 项`, list: keywordHit.value }]
      : [];
  }
  return [
    { key: 'pin', title: '置顶', list: pinnedList.value },
    { key: 'rest', title: editing.value ? '其他' : '全部', list: restList.value },
  ].filter((g) => g.list.length);
});

const hint = computed(() => {
  if (swapSource.value) return `点下面任一项替换「${swapSource.value.label}」`;
  if (editing.value) {
    return pinnedList.value.length >= pinLimit.value
      ? `置顶已满 ${pinLimit.value} 个 · 先点上方一项，再点新的换上`
      : `点项目切换置顶 · 最多 ${pinLimit.value} 个`;
  }
  if (keywordHit.value) return `匹配 ${keywordHit.value.length} 项`;
  return `共 ${items.value.length} 项`;
});

function statText(item) {
  if (!item.times) return '未开始';
  return `${item.times}次·${fmtCompact(item.totalSeconds)}`;
}

async function onTile(item) {  if (!editing.value) {
    emit('pick', item);
    emit('update:modelValue', false);
    return;
  }

  notice.value = '';

  if (item.pinned) {
    // 再点一次同一项 = 取消选择
    swapSource.value = swapSource.value?.id === item.id ? null : item;
    return;
  }

  try {
    if (swapSource.value) {
      const from = swapSource.value;
      swapSource.value = null;
      await store.pinFocus(item.id, true, from.id);
      return;
    }
    if (pinnedList.value.length >= pinLimit.value) {
      notice.value = `置顶已满 ${pinLimit.value} 个，先点上方一个项目选中，再点这里换下`;
      return;
    }
    await store.pinFocus(item.id, true);
  } catch (e) {
    notice.value = e?.message || '置顶失败，请重试';
  }
}

function close() {
  emit('update:modelValue', false);
}

async function unpinSource() {
  const src = swapSource.value;
  if (!src) return;
  swapSource.value = null;
  notice.value = '';
  await store.pinFocus(src.id, false);
}
</script>

<template>
  <SheetModal
    :model-value="modelValue"
    title="选择项目"
    @request-close="close"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="fz-toolbar">
      <label class="fz-search">
        <Icon name="search" :size="15" />
        <input v-model="keyword" type="text" placeholder="搜索项目" enterkeyhint="search" />
        <button v-if="keyword" class="fz-clear" type="button" aria-label="清空" @click="keyword = ''">
          <Icon name="close" :size="13" />
        </button>
      </label>
      <button class="fz-mode" :class="{ on: editing }" type="button" @click="editing = !editing">
        {{ editing ? '完成' : '置顶' }}
      </button>
    </div>

    <div class="fz-hint-row">
      <p class="fz-hint">{{ hint }}</p>
      <button v-if="swapSource" class="fz-hint-act" type="button" @click="unpinSource">取消置顶</button>
    </div>

    <p v-if="notice" class="fz-notice">{{ notice }}</p>

    <section v-for="g in sections" :key="g.key" class="fz-group">
      <h3 class="fz-group-title">{{ g.title }}</h3>
      <div class="fz-grid">
        <button
          v-for="item in g.list"
          :key="item.id"
          class="fz-tile"
          :class="{
            'is-pin': editing && item.pinned,
            'is-source': swapSource && swapSource.id === item.id,
          }"
          type="button"
          @click="onTile(item)"
        >
          <span class="fz-tile-name">{{ item.label }}</span>
          <span v-if="!editing" class="fz-tile-stat">{{ statText(item) }}</span>
          <span v-if="editing" class="fz-tile-star">
            <Icon
              v-if="swapSource && swapSource.id === item.id"
              name="arrowRight"
              :size="11"
            />
            <Icon v-else name="star" :size="11" :filled="item.pinned" />
          </span>
        </button>
      </div>
    </section>

    <p v-if="!sections.length" class="fz-empty">
      {{ items.length ? '没有匹配的项目' : '还没有项目，先去设置里添加' }}
    </p>
  </SheetModal>
</template>

<style scoped>
.fz-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
}

.fz-search {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  flex: 1;
  min-width: 0;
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

.fz-mode {
  flex: none;
  height: 42px;
  padding: 0 15px;
  border-radius: 12px;
  background: var(--bg-soft);
  font-size: 13px;
  font-weight: 500;
  color: var(--text-2);
  transition: background-color 0.16s var(--ease), color 0.16s var(--ease);
}

.fz-mode.on {
  background: var(--accent);
  color: var(--on-accent);
}

.fz-hint-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-top: 10px;
}

.fz-hint {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 11px;
  letter-spacing: 0.02em;
  color: var(--text-3);
}

.fz-hint-act {
  flex: none;
  font-size: 11px;
  color: var(--text-2);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.fz-notice {
  margin: 10px 0 0;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--accent-soft);
  font-size: 11px;
  line-height: 1.5;
  color: var(--accent-ink);
}

.fz-group {
  margin-top: 16px;
}

.fz-group-title {
  margin-bottom: 2px;
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.12em;
  color: var(--text-3);
}

.fz-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
  margin-top: 10px;
}

.fz-tile {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 1;
  padding: 6px;
  border-radius: 12px;
  background: var(--bg-soft);
  transition: transform 0.14s var(--ease), background-color 0.16s var(--ease);
}

.fz-tile:active {
  transform: scale(0.95);
}

.fz-tile-name {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
  font-size: 11px;
  line-height: 1.3;
  text-align: center;
  color: var(--text);
}

/* 有统计小字时名称整体上移，给底部留一行 */
.fz-tile-name:has(+ .fz-tile-stat) {
  transform: translateY(-5px);
}

.fz-tile-stat {
  position: absolute;
  right: 4px;
  bottom: 6px;
  left: 4px;
  overflow: hidden;
  font-family: var(--font-mono);
  font-size: clamp(7px, 1.85vw, 8px);
  line-height: 1;
  letter-spacing: 0.01em;
  color: var(--text-3);
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.fz-tile-star {
  position: absolute;
  top: 5px;
  right: 5px;
  display: grid;
  place-items: center;
  color: var(--line-strong);
}

.fz-tile.is-pin {
  background: var(--accent-soft);
}

.fz-tile.is-pin .fz-tile-star {
  color: var(--accent);
}

/* 待替换源：加一圈强调描边，右上角换成箭头 */
.fz-tile.is-source {
  background: var(--accent-soft);
  box-shadow: inset 0 0 0 2px var(--accent);
}

.fz-tile.is-source .fz-tile-star {
  color: var(--accent);
}

.fz-empty {
  padding: var(--sp-8) 0;
  font-size: 13px;
  color: var(--text-3);
  text-align: center;
}

/* 纸刊：虚线分隔下要留出呼吸，否则搜索框贴线 */
:root[data-theme='paper'] .fz-toolbar {
  margin-top: 16px;
}

:root[data-theme='paper'] .fz-tile {
  box-shadow: inset 0 0 0 1px var(--line);
}

/* 纸刊的强调色偏浅，星标压深一档才看得清 */
:root[data-theme='paper'] .fz-tile.is-pin .fz-tile-star {
  color: var(--accent-ink);
}

:root[data-theme='paper'] .fz-tile.is-source {
  box-shadow: inset 0 0 0 2px var(--accent-ink);
}
</style>
