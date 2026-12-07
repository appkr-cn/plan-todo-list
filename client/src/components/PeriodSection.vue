<script setup>
import ProgressBar from './ProgressBar.vue';
import Icon from './Icon.vue';

const props = defineProps({
  period: { type: Object, required: true },
  readonly: { type: Boolean, default: false },
  lockItems: { type: Boolean, default: false },
});

defineEmits(['toggle', 'note']);
</script>

<template>
  <section class="pgroup">
    <header class="pgroup-head">
      <div class="pgroup-name">
        <span class="pgroup-dot" :class="`is-${period.status}`" />
        {{ period.name }}
      </div>
      <div class="pgroup-time">{{ period.start }} – {{ period.end }}</div>
    </header>

    <ProgressBar :done="period.progress.done" :total="period.progress.total" :height="3" />

    <ul class="pgroup-list">
      <li
        v-for="item in period.items"
        :key="item.id"
        class="check-row"
        :class="{ done: item.done, 'is-static': readonly, 'is-locked': lockItems }"
        @click="!readonly && !lockItems && $emit('toggle', item.id, !item.done)"
      >
        <span class="check-box">
          <Icon v-if="item.done" name="check" :size="12" />
        </span>
        <span class="check-label">{{ item.label }}</span>
      </li>
    </ul>

    <textarea
      v-if="!readonly"
      class="note"
      rows="2"
      :value="period.note"
      placeholder="小结"
      @input="$emit('note', period.id, $event.target.value)"
    />
    <p v-else-if="period.note" class="note-readonly">{{ period.note }}</p>
  </section>
</template>

<style scoped>
.pgroup {
  padding: var(--sp-5) 0;
  border-bottom: 1px solid var(--line);
}

.pgroup:last-child {
  border-bottom: 0;
}

.pgroup-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  margin-bottom: var(--sp-3);
}

.pgroup-name {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.pgroup-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--state-empty);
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
  font-size: 12px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}

.pgroup-list {
  margin: var(--sp-2) 0 var(--sp-3);
}

.check-row {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  min-height: 48px;
  padding: var(--sp-2) 0;
  cursor: pointer;
  -webkit-user-select: none;
  user-select: none;
}

.check-row.is-static {
  cursor: default;
  min-height: 40px;
}

.check-row.is-locked {
  cursor: default;
}

.check-box {
  display: grid;
  place-items: center;
  flex: none;
  width: 20px;
  height: 20px;
  border-radius: 7px;
  box-shadow: inset 0 0 0 1.5px var(--line-strong);
  color: #fff;
  transition: background-color 0.18s var(--ease), box-shadow 0.18s var(--ease);
}

.check-row.done .check-box {
  background: var(--accent);
  box-shadow: none;
}

.check-label {
  font-size: 15px;
  color: var(--text);
  transition: color 0.18s var(--ease);
}

.check-row.done .check-label {
  color: var(--text-3);
  text-decoration: line-through;
  text-decoration-color: var(--line-strong);
}

.note {
  display: block;
  width: 100%;
  padding: var(--sp-3) var(--sp-4);
  border: 0;
  border-radius: var(--r-sm);
  background: var(--bg-soft);
  color: var(--text);
  font-size: 14px;
  line-height: 1.6;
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
  padding: var(--sp-3) 0 0;
  color: var(--text-2);
  font-size: 14px;
  line-height: 1.65;
  white-space: pre-wrap;
}
</style>
