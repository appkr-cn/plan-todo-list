<script setup>
import { computed, onBeforeUnmount, ref } from 'vue';
import Icon from './Icon.vue';

const props = defineProps({
  period: { type: Object, required: true },
  index: { type: Number, default: 0 },
  readonly: { type: Boolean, default: false },
  lockItems: { type: Boolean, default: false },
  locked: { type: Boolean, default: false },
  placeholder: { type: Boolean, default: false },
});

const emit = defineEmits(['toggle', 'note', 'void', 'void-start']);

const code = computed(() => String(props.period.periodKey || '').toUpperCase());

// 只读场景（记录详情）没有作废入口，用状态戳把状态留在抬头上
const stamp = computed(
  () => ({ done: 'DONE', partial: 'DOING', todo: 'TODO', empty: 'EMPTY', void: 'VOID' })[props.period.status] || 'TODO'
);

// 单时段最多展示 3 个项目，其余不铺到界面上
const visibleItems = computed(() => (props.period.items || []).slice(0, 3));

// 一天做完之后入口就成了一条状态：没作废的段显示 DONE，已作废的段留 VOID 章
const voidText = computed(() => {
  if (props.locked) return props.period.voided ? 'VOID' : 'DONE';
  return props.period.voided ? 'UNDO' : 'VOID';
});

// 归档票根（记录详情只读态）一律不做左右两侧的半圆开口
const bare = computed(() => props.readonly);

// 作废按钮：按下后先用 2 秒把票底红线拉满，拉满的同一刻碎纸机也演完，再真正落章
// 恢复反向走一遍，1.5 秒把红章揭掉、酸柠线从右往左退回去，然后才真正撤销
const VOID_MS = 2000;
const RESTORE_MS = 1500;
const pendingId = ref(null);
const undoingId = ref(null);
let pendingTimer;
let undoTimer;

function onVoidClick(period) {
  if (props.locked) return;
  if (period.voided) {
    if (undoingId.value || pendingId.value) return;
    undoingId.value = period.id;
    undoTimer = setTimeout(() => {
      undoingId.value = null;
      emit('void', period.id, false);
    }, RESTORE_MS);
    return;
  }
  if (pendingId.value) return;
  emit('void-start', period.id);
  pendingId.value = period.id;
  pendingTimer = setTimeout(() => {
    pendingId.value = null;
    emit('void', period.id, true);
  }, VOID_MS);
}

onBeforeUnmount(() => {
  clearTimeout(pendingTimer);
  clearTimeout(undoTimer);
});
</script>

<template>
  <section
    class="pgroup"
    :class="[period.voided ? 'is-void' : `is-${period.status}`, { 'is-bare': bare || placeholder, 'is-blank': placeholder }]"
  >
    <span class="ticket-perf" aria-hidden="true" />
    <span v-if="pendingId && pendingId === period.id" class="void-progress" aria-hidden="true" />
    <span v-if="undoingId && undoingId === period.id" class="void-progress is-restore" aria-hidden="true" />
    <span v-if="period.voided" class="void-stamp" :class="{ 'is-lifting': undoingId === period.id }" aria-hidden="true">VOID</span>

    <div class="ticket-bar">
      <span class="ticket-code">
        <template v-if="index">{{ String(index).padStart(2, '0') }} / </template>{{ code }}
      </span>
      <span class="ticket-side">
        <span class="ticket-time">{{ period.start }} – {{ period.end }}</span>
        <span v-if="readonly" class="ticket-stamp" :class="`is-${period.status}`">{{ stamp }}</span>
        <button
          v-if="!readonly && !placeholder"
          class="ticket-void"
          :class="{
            'is-undo': period.voided,
            'is-pending': pendingId === period.id,
            'is-restoring': undoingId === period.id,
            'is-locked': locked,
          }"
          type="button"
          :disabled="locked || (pendingId && pendingId === period.id) || (undoingId && undoingId === period.id)"
          @click="onVoidClick(period)"
        >
          <span class="ticket-void-text">{{ voidText }}</span>
        </button>
      </span>
    </div>

    <header class="pgroup-head">
      <span class="pgroup-title">
        <span v-if="index" class="pgroup-index">{{ String(index).padStart(2, '0') }}</span>
        <span class="pgroup-dot" :class="`is-${period.status}`" />
        {{ period.name }}
      </span>
      <span class="pgroup-time">{{ period.start }} – {{ period.end }}</span>

      <ul v-if="visibleItems.length" class="pgroup-inline">
        <li
          v-for="item in visibleItems"
          :key="item.id"
          class="inline-check"
          :class="{ done: item.done, 'is-static': readonly || lockItems || period.voided }"
          @click="!readonly && !lockItems && !period.voided && $emit('toggle', item.id, !item.done)"
        >
          <span class="inline-box">
            <Icon v-if="item.done" name="check" :size="10" />
          </span>
          <span class="inline-label">{{ item.label }}</span>
        </li>
      </ul>
      <span v-else class="pgroup-blank">未安排</span>
    </header>

    <div class="ticket-tear" aria-hidden="true" />

    <textarea
      v-if="!readonly && !placeholder"
      class="note"
      rows="1"
      :value="period.note"
      :readonly="period.voided"
      placeholder="小结"
      @input="$emit('note', period.id, $event.target.value)"
    />
    <p v-else-if="period.note" class="note-readonly">{{ period.note }}</p>
  </section>
</template>

<style scoped>
.pgroup {
  padding: 16px 0;
  border-bottom: 1px solid var(--line);
}

.pgroup:last-child {
  border-bottom: 0;
}

/* 票根专用的几块结构，默认不参与布局，只在纸刊主题里展开 */
.ticket-bar,
.ticket-tear,
.ticket-perf {
  display: none;
}

.pgroup-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
}

.pgroup-title {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.pgroup-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--state-empty);
}

/* 编号只在纸刊主题露出，其余主题保持原来的圆点开头 */
.pgroup-index {
  display: none;
}

.pgroup-dot.is-todo {
  box-shadow: inset 0 0 0 1.5px var(--line-strong);
  background: transparent;
}

.pgroup-dot.is-partial {
  background: var(--state-partial);
}

.pgroup-dot.is-done {
  background: var(--accent);
}

.pgroup-time {
  flex: none;
  color: var(--text-3);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

/* 空票根里的占位字：这一天这一段还没排项目 */
.pgroup-blank {
  flex: 1 1 auto;
  color: var(--text-3);
  font-size: 13px;
  letter-spacing: 0.02em;
}

.pgroup-inline {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  /* 整行在头部行盒里居中：勾选框的中心和时段名对齐，不再跟着 13px 小字的基线往下掉 */
  align-self: center;
  justify-content: flex-start;
  gap: 12px;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.inline-check {
  display: flex;
  align-items: center;
  gap: 7px;
  flex: 0 1 auto;
  min-width: 0;
  padding: 2px 0;
  cursor: pointer;
  -webkit-user-select: none;
  user-select: none;
}

.inline-check.is-static {
  cursor: default;
}

.inline-box {
  display: grid;
  flex: none;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: 5px;
  box-shadow: inset 0 0 0 1.4px var(--line-strong);
  color: #fff;
  transition: background-color 0.18s var(--ease), box-shadow 0.18s var(--ease);
}

.inline-check.done .inline-box {
  background: var(--accent);
  box-shadow: inset 0 0 0 1.4px var(--accent);
}

.inline-label {
  min-width: 0;
  color: var(--text);
  font-size: 13.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color 0.18s var(--ease);
}

.inline-check.done .inline-label {
  color: var(--text-3);
}

/* 作废：其他主题没有票根，至少把项目划掉 */
.pgroup.is-void .inline-label {
  text-decoration: line-through;
  text-decoration-thickness: 1px;
}

.pgroup.is-void .pgroup-dot {
  background: var(--text-3);
  box-shadow: none;
}

.note {
  display: block;
  width: 100%;
  min-height: 42px;
  margin-top: 8px;
  padding: 9px var(--sp-3);
  border: 0;
  border-radius: var(--r-sm);
  background: var(--bg-soft);
  color: var(--text);
  font-size: 13px;
  line-height: 1.5;
  resize: none;
  outline: none;
  transition: background-color 0.18s var(--ease);
}

.note::placeholder {
  color: var(--text-3);
}

.note:focus {
  background: var(--bg-sink);
}

.note-readonly {
  padding: 4px 0 0;
  color: var(--text-2);
  font-size: 13px;
  line-height: 1.5;
  white-space: pre-wrap;
}
</style>
