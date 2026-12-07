<script setup>
import { onMounted, reactive, ref } from 'vue';
import { useAppStore } from '../../stores/app';
import SubHeader from '../../components/SubHeader.vue';
import SheetModal from '../../components/SheetModal.vue';
import Icon from '../../components/Icon.vue';

const store = useAppStore();

const formOpen = ref(false);
const deleteTarget = ref(null);
const busy = ref(false);
const errMsg = ref('');
const message = ref('');

const form = reactive({ id: '', label: '', key: '' });

onMounted(() => {
  if (!store.items.length) store.bootstrap().catch(() => {});
});

function flash(text) {
  message.value = text;
  clearTimeout(flash.timer);
  flash.timer = setTimeout(() => {
    message.value = '';
  }, 2200);
}

function openCreate() {
  form.id = '';
  form.label = '';
  form.key = '';
  errMsg.value = '';
  formOpen.value = true;
}

function openEdit(item) {
  form.id = item.id;
  form.label = item.label;
  form.key = item.key;
  errMsg.value = '';
  formOpen.value = true;
}

async function submit() {
  if (busy.value) return;
  if (!form.label.trim()) {
    errMsg.value = '项目名称不能为空';
    return;
  }

  busy.value = true;
  errMsg.value = '';
  try {
    const payload = {
      label: form.label.trim(),
      key: form.key.trim() || `item_${Date.now().toString(36)}`,
    };
    if (form.id) {
      await store.editItem(form.id, payload);
      flash('已更新');
    } else {
      await store.addItem(payload);
      flash('已添加');
    }
    formOpen.value = false;
  } catch (e) {
    errMsg.value = e.message || '保存失败';
  } finally {
    busy.value = false;
  }
}

async function remove() {
  if (!deleteTarget.value || busy.value) return;
  busy.value = true;
  try {
    await store.removeItem(deleteTarget.value.id);
    deleteTarget.value = null;
    flash('已删除');
  } catch (e) {
    flash(e.message || '删除失败');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="page">
    <SubHeader title="项目管理" action-text="新增" @action="openCreate" />

    <div v-if="!store.items.length" class="empty">还没有项目</div>

    <ul v-else class="item-list">
      <li v-for="item in store.items" :key="item.id" class="item-row">
        <button class="item-main" type="button" @click="openEdit(item)">
          <span class="item-label">{{ item.label }}</span>
          <span class="item-key">{{ item.key }}</span>
        </button>
        <button class="item-del" type="button" aria-label="删除" @click="deleteTarget = item">
          <Icon name="trash" :size="16" />
        </button>
      </li>
    </ul>

    <Transition name="fade">
      <p v-if="message" class="toast">{{ message }}</p>
    </Transition>

    <SheetModal
      v-model="formOpen"
      :title="form.id ? '编辑项目' : '新增项目'"
      @request-close="formOpen = false"
    >
      <div class="fields">
        <label class="field">
          <span class="field-label">名称</span>
          <input v-model="form.label" class="input" maxlength="12" placeholder="晨跑" />
        </label>

        <label class="field">
          <span class="field-label">标识</span>
          <input v-model="form.key" class="input" placeholder="morning_run" />
        </label>

        <p v-if="errMsg" class="field-err">{{ errMsg }}</p>
      </div>

      <template #footer>
        <button class="btn btn-primary btn-block" type="button" :disabled="busy" @click="submit">
          保存
        </button>
      </template>
    </SheetModal>

    <SheetModal
      :model-value="!!deleteTarget"
      title="删除项目"
      @update:model-value="deleteTarget = null"
      @request-close="deleteTarget = null"
    >
      <p class="confirm-text">
        删除「{{ deleteTarget?.label }}」后，它会从所有时段中移除，历史记录不受影响。
      </p>

      <template #footer>
        <div class="confirm-actions">
          <button class="btn btn-ghost" type="button" @click="deleteTarget = null">取消</button>
          <button class="btn btn-danger" type="button" :disabled="busy" @click="remove">删除</button>
        </div>
      </template>
    </SheetModal>
  </div>
</template>

<style scoped>
.item-list {
  border-top: 1px solid var(--line);
}

.item-row {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  border-bottom: 1px solid var(--line);
}

.item-main {
  display: flex;
  align-items: baseline;
  gap: var(--sp-3);
  flex: 1;
  min-width: 0;
  padding: var(--sp-4) 0;
  text-align: left;
}

.item-label {
  font-size: 15px;
}

.item-key {
  font-size: 11px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-del {
  display: grid;
  place-items: center;
  flex: none;
  width: 32px;
  height: 32px;
  border-radius: 999px;
  color: var(--text-3);
  transition: background-color 0.16s var(--ease), color 0.16s var(--ease), opacity 0.16s var(--ease);
}

.item-del:hover {
  background: var(--bg-soft);
  color: #a13a34;
}

.fields {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  padding: var(--sp-4) 0;
}

.field {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
}

.field-label {
  font-size: 12px;
  color: var(--text-3);
}

.input {
  height: 46px;
  padding: 0 var(--sp-4);
  border: 0;
  border-radius: var(--r-sm);
  background: var(--bg-soft);
  font-size: 15px;
  outline: none;
  transition: background-color 0.16s var(--ease);
}

.input:focus {
  background: var(--bg-sink);
}

.field-err {
  font-size: 13px;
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

.toast {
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

@media (hover: hover) {
  .item-del {
    opacity: 0;
  }

  .item-row:hover .item-del,
  .item-del:focus-visible {
    opacity: 1;
  }
}
</style>
