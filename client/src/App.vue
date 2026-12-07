<script setup>
import { onMounted } from 'vue';
import { useAppStore } from './stores/app';
import AppTabBar from './components/AppTabBar.vue';

const store = useAppStore();

onMounted(() => {
  store.bootstrap().catch((e) => {
    store.error = e.message || '数据加载失败';
  });
});
</script>

<template>
  <div class="app">
    <div v-if="store.error" class="boot-error">
      <p>{{ store.error }}</p>
      <button class="btn btn-ghost" type="button" @click="store.bootstrap()">重试</button>
    </div>

    <RouterView v-slot="{ Component }">
      <Transition name="fade" mode="out-in">
        <component :is="Component" />
      </Transition>
    </RouterView>

    <AppTabBar />
  </div>
</template>

<style scoped>
.app {
  min-height: 100%;
}

.boot-error {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  align-items: flex-start;
  max-width: 560px;
  margin: 0 auto;
  padding: var(--sp-6) var(--sp-5);
  color: var(--text-2);
  font-size: 14px;
}
</style>
