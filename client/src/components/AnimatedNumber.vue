<script setup>
import { onBeforeUnmount, ref, watch } from 'vue';

const props = defineProps({
  value: { type: Number, default: 0 },
  duration: { type: Number, default: 420 },
});

const shown = ref(props.value);
let raf = 0;

const reduced =
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const easeOut = (t) => 1 - Math.pow(1 - t, 3);

watch(
  () => props.value,
  (to, from) => {
    if (reduced) {
      shown.value = to;
      return;
    }
    cancelAnimationFrame(raf);
    const startValue = Number.isFinite(from) ? from : 0;
    const startTime = performance.now();

    const step = (now) => {
      const p = Math.min(1, (now - startTime) / props.duration);
      shown.value = Math.round(startValue + (to - startValue) * easeOut(p));
      if (p < 1) raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
  }
);

onBeforeUnmount(() => cancelAnimationFrame(raf));
</script>

<template>
  <span class="num">{{ shown }}</span>
</template>

<style scoped>
.num {
  font-variant-numeric: tabular-nums;
}
</style>
