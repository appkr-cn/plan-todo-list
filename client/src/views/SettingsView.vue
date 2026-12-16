<script setup>
import { ref, computed } from 'vue';
import { useAppStore } from '../stores/app';
import Icon from '../components/Icon.vue';
import SheetModal from '../components/SheetModal.vue';

const store = useAppStore();
const version = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

const confirming = ref('');
const busy = ref(false);
const message = ref('');
const fileInput = ref(null);
const pendingImport = ref(null);

const MODAL = {
  import: {
    title: '导入数据',
    text: '导入后将用备份文件覆盖当前全部数据（日程、项目、时段与专注记录），且不可恢复。',
    btn: '确认导入',
  },
  seed: {
    title: '载入示例数据',
    text: '将载入完整的示例项目、时段配置与近 7 天示例日程。',
    btn: '确认载入',
  },
  clearSeed: {
    title: '清空示例数据',
    text: '将删除示例来源的项目与日程，你自己添加的数据不受影响。',
    btn: '确认清空',
  },
  clearAll: {
    title: '清除全部数据',
    text: '将删除全部日程、项目、时段配置与专注记录，回到全新空库，不可恢复。',
    btn: '确认清除',
  },
};

const modal = computed(() => MODAL[confirming.value] || MODAL.seed);

function flash(text) {
  message.value = text;
  clearTimeout(flash.timer);
  flash.timer = setTimeout(() => {
    message.value = '';
  }, 2200);
}

function pad(n) {
  return String(n).padStart(2, '0');
}

async function backup() {
  if (busy.value) return;
  busy.value = true;
  try {
    const data = await store.fetchBackup();
    const now = new Date();
    const name = `plan-todo-backup-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.json`;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    flash('备份文件已下载');
  } catch (e) {
    flash(e.message || '备份失败');
  } finally {
    busy.value = false;
  }
}

function pickImportFile() {
  if (busy.value) return;
  fileInput.value?.click();
}

async function onFileChange(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const src = parsed && typeof parsed === 'object' && parsed.data ? parsed.data : parsed;
    if (!src || !Array.isArray(src.items) || !Array.isArray(src.schedules)) {
      flash('备份文件格式不正确');
      return;
    }
    pendingImport.value = parsed;
    confirming.value = 'import';
  } catch {
    flash('文件不是有效的 JSON 备份');
  }
}

function onLoadSeed() {
  if (busy.value) return;
  if (store.hasUserData) return;
  if (store.hasSeedData) {
    flash('已有示例数据，无需重复载入');
    return;
  }
  confirming.value = 'seed';
}

async function run(kind) {
  if (busy.value) return;
  busy.value = true;
  try {
    if (kind === 'import') {
      await store.importData(pendingImport.value);
      flash('数据已导入');
      pendingImport.value = null;
    } else if (kind === 'seed') {
      await store.loadSeed();
      flash('示例数据已载入');
    } else if (kind === 'clearSeed') {
      const res = await store.clearSeed();
      const total = (res?.deletedSchedules || 0) + (res?.deletedItems || 0);
      flash(total > 0 ? '示例数据已清空' : '没有可清空的示例数据');
    } else if (kind === 'clearAll') {
      await store.clearAll();
      flash('已清除全部数据');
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
  <div class="page page-form">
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

    <section class="group data-group">
      <h2 class="group-title">数据管理</h2>
      <button class="row row-btn" type="button" :disabled="busy" @click="backup">备份数据</button>
      <button class="row row-btn" type="button" :disabled="busy" @click="pickImportFile">导入数据</button>
      <button
        class="row row-btn"
        type="button"
        :disabled="busy || store.hasUserData"
        @click="onLoadSeed"
      >
        载入示例数据
      </button>
      <p v-if="store.hasUserData" class="row-hint">已有手动数据，不能再载入示例数据</p>
      <button class="row row-btn" type="button" :disabled="busy" @click="confirming = 'clearSeed'">
        清空示例数据
      </button>
      <button class="row row-btn danger" type="button" :disabled="busy" @click="confirming = 'clearAll'">
        清除全部数据
      </button>
      <input ref="fileInput" class="file-input" type="file" accept="application/json,.json" @change="onFileChange" />
    </section>

    <Transition name="fade">
      <p v-if="message" class="settings-toast">{{ message }}</p>
    </Transition>

    <SheetModal
      :model-value="!!confirming"
      :title="modal.title"
      @update:model-value="confirming = ''"
      @request-close="confirming = ''"
    >
      <p class="confirm-text">{{ modal.text }}</p>

      <template #footer>
        <div class="confirm-actions">
          <button class="btn btn-ghost" type="button" @click="confirming = ''">取消</button>
          <button
            class="btn"
            :class="confirming === 'seed' ? 'btn-primary' : 'btn-danger'"
            type="button"
            :disabled="busy"
            @click="run(confirming)"
          >
            {{ modal.btn }}
          </button>
        </div>
      </template>
    </SheetModal>
  </div>
</template>

<style scoped>
.group {
  border-top: 1px solid var(--line);
}

.data-group {
  margin-top: var(--sp-6);
}

.group-title {
  margin: 0;
  padding: var(--sp-3) 0 var(--sp-1);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.04em;
  color: var(--text-3);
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

.row:disabled {
  opacity: 0.4;
  cursor: not-allowed;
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

.row-btn {
  justify-content: center;
  background: transparent;
  border-left: 0;
  border-right: 0;
  border-top: 0;
  font-family: inherit;
  cursor: pointer;
}

.row-btn.danger {
  color: var(--danger);
}

.data-group > .row-btn:last-of-type {
  border-bottom: 0;
}

.row-hint {
  margin: 0;
  padding: var(--sp-2) 0;
  border-bottom: 1px solid var(--line);
  font-size: 12px;
  color: var(--text-3);
  text-align: center;
}

.file-input {
  display: none;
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
  background: var(--danger);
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