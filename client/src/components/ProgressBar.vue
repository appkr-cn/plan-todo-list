<script setup>
import { computed } from 'vue';

const props = defineProps({
  done: { type: Number, default: 0 },
  total: { type: Number, default: 0 },
  height: { type: Number, default: 4 },
});

const percent = computed(() => (props.total > 0 ? Math.round((props.done / props.total) * 100) : 0));
</script>

<template>
  <div class="track" :style="{ height: `${height}px` }">
    <div class="fill" :style="{ width: `${percent}%` }" />
  </div>
</template>

<style scoped>
.track {
  width: 100%;
  border-radius: 999px;
  background: var(--bg-sink);
  overflow: hidden;
}

.fill {
  height: 100%;
  border-radius: 999px;
  background: var(--accent);
  transition: width 0.52s cubic-bezier(0.22, 1.08, 0.32, 1);
}
</style>
