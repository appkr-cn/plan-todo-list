<script setup>
import { computed } from 'vue';

const props = defineProps({
  name: { type: String, required: true },
  size: { type: Number, default: 18 },
  filled: { type: Boolean, default: false },
});

const paths = {
  home: ['M4 10.5 12 3.5l8 7v9a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z'],
  calendar: ['M4 6.5h16v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z', 'M8 3.5v4M16 3.5v4M4 10.5h16'],
  record: [
    'M6 4.5h12a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-14a1 1 0 0 1 1-1z',
    'M8.5 9h7M8.5 12.5h7M8.5 16h4',
  ],
  settings: ['M4 7.5h6M14 7.5h6', 'M4 16.5h4M12 16.5h8', 'M12 5.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4z', 'M8 14.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4z'],
  plus: ['M12 5v14M5 12h14'],
  arrowRight: ['M9 6l6 6-6 6'],
  arrowLeft: ['M15 6l-6 6 6 6'],
  close: ['M6 6l12 12M18 6L6 18'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  trash: ['M4.5 7h15', 'M9.5 7V4.5h5V7', 'M6.5 7l.8 12a1 1 0 0 0 1 1h7.4a1 1 0 0 0 1-1l.8-12'],
  edit: ['M4 20h4L19 9a2 2 0 0 0-3-3L5 17z'],
  sparkles: ['M11 3.5l1.6 4.1 4.1 1.6-4.1 1.6L11 14.9 9.4 10.8 5.3 9.2l4.1-1.6z', 'M17.5 13.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z'],
  grid: ['M4 4.5h6.5V11H4z', 'M13.5 4.5H20V11h-6.5z', 'M4 13h6.5v6.5H4z', 'M13.5 13H20v6.5h-6.5z'],
  sun: ['M12 16.2a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4z', 'M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4'],
  moon: ['M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a8.6 8.6 0 1 0 11.1 11.1z'],
  clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 7.5V12l3 2'],
  layers: ['M12 3.5 3.5 8l8.5 4.5L20.5 8z', 'M3.5 12.5 12 17l8.5-4.5'],
  file: ['M6 3.5h8L18.5 8v12.5H6z', 'M14 3.5V8h4.5', 'M9 12h6M9 15.5h6'],
  tag: ['M4 5.5h7l8.5 8.5-5 5L6 10.5z', 'M8 9.5h.01'],
  play: [
    'M8.8 6.4c0-.92 1.02-1.47 1.78-1.02l8.86 5.6a1.18 1.18 0 0 1 0 2.04l-8.86 5.6c-.76.45-1.78-.1-1.78-1.02z',
  ],
  pause: ['M9.5 5.5v13M14.5 5.5v13'],
  stop: ['M7.5 7.5h9v9h-9z'],
  star: [
    'M12 3.6l2.62 5.3 5.85.86-4.23 4.12 1 5.82L12 16.96l-5.24 2.74 1-5.82L3.53 9.76l5.85-.86z',
  ],
  search: ['M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z', 'M16 16l3.6 3.6'],
};

const dList = computed(() => paths[props.name] || []);
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    :fill="filled ? 'currentColor' : 'none'"
    :stroke="filled ? 'none' : 'currentColor'"
    stroke-width="1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path v-for="(d, i) in dList" :key="i" :d="d" />
  </svg>
</template>
