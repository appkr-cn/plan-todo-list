<script setup>
defineProps({
  status: { type: String, default: 'empty' },
  size: { type: Number, default: 28 },
  label: { type: String, default: '' },
});
</script>

<template>
  <span
    class="block"
    :class="`is-${status}`"
    :style="{ width: `${size}px`, height: `${size}px` }"
    :title="label || undefined"
  />
</template>

<style scoped>
.block {
  display: inline-block;
  border-radius: 7px;
  background: var(--state-empty);
  transition: background-color 0.2s var(--ease);
}

.is-empty {
  background: var(--state-empty);
}

.is-todo {
  background: var(--state-todo);
  box-shadow: inset 0 0 0 1px var(--line-strong);
}

.is-partial {
  background: var(--state-partial);
}

.is-done {
  background: var(--state-done);
}

/* 作废：灰底压一层斜纹 */
.is-void {
  background-color: var(--bg-sink);
  background-image: repeating-linear-gradient(
    -45deg,
    rgba(17, 17, 16, 0.26) 0 1px,
    transparent 1px 4px
  );
  box-shadow: inset 0 0 0 1px var(--line-strong);
}
</style>
