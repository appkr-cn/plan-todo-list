<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import Icon from './Icon.vue';

const route = useRoute();

const tabs = [
  { to: '/', label: '首页', icon: 'home', base: '/' },
  { to: '/schedule', label: '日程', icon: 'calendar', base: '/schedule' },
  { to: '/records', label: '记录', icon: 'record', base: '/records' },
  { to: '/settings', label: '设置', icon: 'settings', base: '/settings' },
];

const activePath = computed(() => route.path);
</script>

<template>
  <nav class="tabbar">
    <div class="tabbar-inner">
      <RouterLink
        v-for="tab in tabs"
        :key="tab.to"
        :to="tab.to"
        class="tab"
        :class="{ active: tab.base === '/' ? activePath === '/' : activePath.startsWith(tab.base) }"
      >
        <Icon :name="tab.icon" :size="20" />
        <span class="tab-label">{{ tab.label }}</span>
      </RouterLink>
    </div>
  </nav>
</template>

<style scoped>
.tabbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 40;
  padding-bottom: env(safe-area-inset-bottom);
  background: var(--tab-bg);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  box-shadow: inset 0 1px 0 var(--line);
}

.tabbar-inner {
  display: flex;
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
  height: 60px;
}

.tab {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  color: var(--text-3);
  text-decoration: none;
  transition: color 0.18s var(--ease);
}

.tab-label {
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.01em;
}

.tab.active {
  color: var(--text);
}
/* ===== 桌面端：底部标签收成居中胶囊 ===== */
@media (min-width: 768px) {
  .tabbar {
    left: 50%;
    right: auto;
    transform: translateX(-50%);
    bottom: 20px;
    width: 420px;
    border-radius: 22px;
    box-shadow: 0 0 0 1px var(--line), 0 18px 40px -24px rgba(0, 0, 0, 0.45);
  }

  .tabbar-inner {
    max-width: none;
    height: 56px;
  }
}
</style>
