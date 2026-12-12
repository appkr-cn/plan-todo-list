<script setup>
import { computed, ref, watch } from 'vue';
import { useAppStore } from '../stores/app';
import SheetModal from './SheetModal.vue';
import Icon from './Icon.vue';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
});

const emit = defineEmits(['update:modelValue', 'pick']);

const store = useAppStore();
const keyword = ref('');
const editing = ref(false);

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      keyword.value = '';
      editing.value = false;
    }
  }
);

const items = computed(() => store.focus.items);
const pinLimit = computed(() => store.focus.pinLimit);

const keywordHit = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return null;
  return items.value.filter((i) => i.label.toLowerCase().includes(kw));
});

const pinnedList = computed(() => items.value.filter((i) => i.pinned));
const restList = computed(() => items.value.filter((i) => !i.pinned));

async function togglePin(item) {
  await store.pinFocus(item.id, !item.pinned);
}

function onTile(item) {
  if (editing.value) {
    togglePin(item);
    return;
  }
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

    <p class="fz-hint">
      {{
        editing
          ? `点项目切换置顶 · 最多 ${pinLimit} 个`
          : keywordHit
            ? `匹配 ${keywordHit.length} 项`
            : `共 ${items.length} 项`
      }}
    </p>

    <!-- 置顶编辑：一个宫格管全部，避免点完跳动 -->
    <div v-if="editing" class="fz-grid">
      <button
        v-for="item in keywordHit || items"
        :key="item.id"
        class="fz-tile is-edit"
        :class="{ 'is-pin': item.pinned }"
        type="button"
        @click="onTile(item)"
      >
        <span class="fz-tile-name">{{ item.label }}</span>
        <span class="fz-tile-star"><Icon name="star" :size="11" :filled="item.pinned" /></span>
      </button>
    </div>

    <!-- 浏览：搜索命中优先，否则置顶 + 全部两组 -->
    <template v-else>
      <template v-if="keywordHit">
        <div v-if="keywordHit.length" class="fz-grid fz-grid-search">
          <button v-for="item in keywordHit" :key="item.id" class="fz-tile" type="button" @click="onTile(item)">
            <span class="fz-tile-name">{{ item.label }}</span>
          </button>
        </div>
        <p v-else class="fz-empty">没有匹配的项目</p>
      </template>

      <template v-else>
        <section v-if="pinnedList.length" class="fz-group">
          <h3 class="fz-group-title">置顶</h3>
          <div class="fz-grid">
            <button v-for="item in pinnedList" :key="item.id" class="fz-tile" type="button" @click="onTile(item)">
              <span class="fz-tile-name">{{ item.label }}</span>
            </button>
          </div>
        </section>

        <section v-if="restList.length" class="fz-group">
          <h3 class="fz-group-title">全部</h3>
          <div class="fz-grid">
            <button v-for="item in restList" :key="item.id" class="fz-tile" type="button" @click="onTile(item)">
              <span class="fz-tile-name">{{ item.label }}</span>
            </button>
          </div>
        </section>

        <p v-if="!items.length" class="fz-empty">还没有项目，先去设置里添加</p>
      </template>
    </template>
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

.fz-hint {
  margin: 10px 0 0;
  font-size: 11px;
  letter-spacing: 0.02em;
  color: var(--text-3);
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

.fz-grid-search {
  margin-top: 16px;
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

.fz-empty {
  padding: var(--sp-8) 0;
  font-size: 13px;
  color: var(--text-3);
  text-align: center;
}

:root[data-theme='paper'] .fz-search,
:root[data-theme='paper'] .fz-mode,
:root[data-theme='paper'] .fz-tile {
  border-radius: 2px;
}

:root[data-theme='paper'] .fz-tile {
  box-shadow: inset 0 0 0 1px var(--line);
}
</style>
