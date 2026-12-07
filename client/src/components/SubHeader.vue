<script setup>
import Icon from './Icon.vue';

defineProps({
  title: { type: String, required: true },
  actionText: { type: String, default: '' },
});

defineEmits(['action']);
</script>

<template>
  <header class="sub-head">
    <RouterLink to="/settings" class="back" aria-label="返回设置">
      <Icon name="arrowLeft" :size="18" />
    </RouterLink>
    <h1 class="sub-title">{{ title }}</h1>
    <button v-if="actionText" class="sub-action" type="button" @click="$emit('action')">
      {{ actionText }}
    </button>
    <span v-else class="sub-action-placeholder" />
  </header>
</template>

<style scoped>
.sub-head {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  margin-bottom: var(--sp-6);
}

.back {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  margin-left: -8px;
  border-radius: 999px;
  color: var(--text);
  transition: background-color 0.16s var(--ease);
}

.back:hover {
  background: var(--bg-soft);
}

.sub-title {
  flex: 1;
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.sub-action {
  font-size: 14px;
  font-weight: 500;
  color: var(--accent-ink);
  padding: var(--sp-1) var(--sp-1);
  transition: opacity 0.16s var(--ease);
}

.sub-action:active {
  opacity: 0.6;
}

.sub-action-placeholder {
  width: 32px;
}
</style>
