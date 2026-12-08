<script setup>
defineProps({
  label: { type: String, required: true },
  active: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
});

defineEmits(['toggle']);
</script>

<template>
  <button
    class="chip"
    :class="{ active, 'is-disabled': disabled && !active }"
    type="button"
    :disabled="disabled && !active"
    @click="$emit('toggle')"
  >
    <span class="chip-dot">
      <svg v-if="active" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
    {{ label }}
  </button>
</template>

<style scoped>
.chip {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  height: 38px;
  padding: 0 var(--sp-4);
  border-radius: 999px;
  background: var(--bg-soft);
  color: var(--text-2);
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
  transition: background-color 0.18s var(--ease), color 0.18s var(--ease), transform 0.18s var(--ease);
}

.chip:active {
  transform: scale(0.96);
}

/* 单时段已选满时，未选中的项目不可再点 */
.chip.is-disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.chip.is-disabled:active {
  transform: none;
}

.chip-dot {
  display: grid;
  place-items: center;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  background: transparent;
  box-shadow: inset 0 0 0 1.5px var(--line-strong);
  color: #fff;
  transition: background-color 0.18s var(--ease), box-shadow 0.18s var(--ease);
}

.chip.active {
  background: var(--accent-soft);
  color: var(--accent-ink);
}

.chip.active .chip-dot {
  background: var(--accent);
  box-shadow: none;
}
</style>
