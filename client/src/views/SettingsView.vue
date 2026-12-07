<script setup>
import { ref } from 'vue';
import { useAppStore } from '../stores/app';
import Icon from '../components/Icon.vue';
import SheetModal from '../components/SheetModal.vue';

const store = useAppStore();
const version = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

const confirming = ref('');
const busy = ref(false);
const message = ref('');

function flash(text) {
  message.value = text;
  clearTimeout(flash.timer);
  flash.timer = setTimeout(() => {
    message.value = '';
  }, 2000);
}

async function run(kind) {
  if (busy.value) return;
  busy.value = true;
  try {
    if (kind === 'clear') {
      await store.clearAll();
      flash('已清空');
    } else {
      await store.restoreSeed();
      flash('已恢复示例数据');
    }
    confirming.value = '';
  } catch (e) {
    flash(e.message || '操作失败');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="page">
    <header class="page-head">
      <h1 class="page-title">设置</h1>
      <span class="page-meta">v{{ version }}</span>
    </header>

    <nav class="group">
      <RouterLink to="/settings/periods" class="row">
        <span class="row-icon"><Icon name="clock" /></span>
        <span class="row-label">时段管理</span>
        <span class="row-meta">{{ store.periods.length }}</span>
        <span class="row-go"><Icon name="arrowRight" :size="16" /></span>
      </RouterLink>

      <RouterLink to="/settings/items" class="row">
        <span class="row-icon"><Icon name="tag" /></span>
        <span class="row-label">项目管理</span>
        <span class="row-meta">{{ store.items.length }}</span>
        <span class="row-go"><Icon name="arrowRight" :size="16" /></span>
      </RouterLink>
    </nav>

    <div class="group group-actions">
      <button class="row row-btn" type="button" @click="confirming = 'seed'">恢复示例数据</button>
      <button class="row row-btn danger" type="button" @click="confirming = 'clear'">清空全部日程</button>
    </div>

    <Transition name="fade">
      <p v-if="message" class="settings-toast">{{ message }}</p>
    </Transition>

    <SheetModal
      :model-value="!!confirming"
      :title="confirming === 'clear' ? '清空全部日程' : '恢复示例数据'"
      @update:model-value="confirming = ''"
      @request-close="confirming = ''"
    >
      <p class="confirm-text">
        {{
          confirming === 'clear'
            ? '将删除全部日程记录，项目库与时段配置都会保留。'
            : '补齐示例项目与近 7 天示例日程，已有数据不会被覆盖。'
        }}
      </p>

      <template #footer>
        <div class="confirm-actions">
          <button class="btn btn-ghost" type="button" @click="confirming = ''">取消</button>
          <button
            class="btn"
            :class="confirming === 'clear' ? 'btn-danger' : 'btn-primary'"
            type="button"
            :disabled="busy"
            @click="run(confirming)"
          >
            确认
          </button>
        </div>
      </template>
    </SheetModal>
  </div>
</template>

<style scoped>
.page-head {
  position: relative;
  justify-content: center;
}

.page-head .page-meta {
  position: absolute;
  right: 0;
  bottom: 0;
}

.group {
  border-top: 1px solid var(--line);
}

.row {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  width: 100%;
  min-height: 56px;
  padding: var(--sp-3) 0;
  border-bottom: 1px solid var(--line);
  color: var(--text);
  text-decoration: none;
  font-size: 15px;
  text-align: left;
  transition: opacity 0.16s var(--ease);
}

.row:active {
  opacity: 0.6;
}

.row-icon {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  color: var(--text-2);
}

.row-label {
  flex: 1;
}

.row-meta {
  font-size: 13px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}

.row-go {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  color: var(--text-3);
}

.group-actions {
  margin-top: var(--sp-8);
  border-top: 0;
}

.row-btn {
  justify-content: center;
  color: var(--text);
}

.row-btn.danger {
  color: #a13a34;
}

.confirm-text {
  padding: var(--sp-2) 0 var(--sp-4);
  font-size: 14px;
  line-height: 1.65;
  color: var(--text-2);
}

.confirm-actions {
  display: flex;
  gap: var(--sp-3);
}

.confirm-actions .btn {
  flex: 1;
}

.confirm-actions .btn-ghost {
  border: 1px solid var(--line);
}

.btn-danger {
  background: #a13a34;
  color: #fff;
}

.settings-toast {
  position: fixed;
  left: 50%;
  bottom: calc(84px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  padding: var(--sp-2) var(--sp-4);
  border-radius: 999px;
  background: rgba(24, 24, 24, 0.9);
  color: #fff;
  font-size: 13px;
  z-index: 60;
}
</style>
