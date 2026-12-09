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
    if (form.id) {
      await store.editItem(form.id, { label: form.label.trim() });
      flash('已更新');
    } else {
      await store.addItem({ label: form.label.trim() });
      flash('已添加');
    }
    formOpen.value = false;
  } catch (e) {
    errMsg.value = e.message || '保存失败';
  } finally {
    busy.value = false;
  }
}

function askDelete() {
  const target = store.items.find((i) => i.id === form.id);
  if (!target) return;
  formOpen.value = false;
  deleteTarget.value = target;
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
  <div class="page page-form">
    <SubHeader title="项目管理" action-text="新增" @action="openCreate" />

    <div v-if="!store.items.length" class="empty">还没有项目</div>

    <ul v-else class="item-grid">
      <li v-for="item in store.items" :key="item.id" class="item-card">
        <button class="item-main" type="button" @click="openEdit(item)">
          <span class="item-label">{{ item.label }}</span>
          <span class="item-key" :title="item.key">{{ item.key }}</span>
        </button>
        <button class="item-edit" type="button" aria-label="编辑" @click.stop="openEdit(item)">
          <Icon name="edit" :size="13" />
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

        <div v-if="form.id" class="field">
          <span class="field-label">编号</span>
          <span class="field-value">{{ form.key }}</span>
        </div>

        <p v-if="errMsg" class="field-err">{{ errMsg }}</p>
      </div>

      <template #footer>
        <button class="btn btn-primary btn-block" type="button" :disabled="busy" @click="submit">
          保存
        </button>
        <button v-if="form.id" class="link-danger" type="button" @click="askDelete">删除项目</button>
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
.item-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--sp-2);
}

.item-card {
  position: relative;
  border-radius: var(--r-sm);
  background: var(--bg-soft);
  transition: background-color 0.16s var(--ease);
}

.item-card:hover {
  background: var(--bg-sink);
}

.item-main {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 100%;
  min-height: 64px;
  padding: var(--sp-3) var(--sp-3);
  text-align: center;
}

.item-label {
  max-width: 100%;
  font-size: 14px;
  font-weight: 500;
  line-height: 1.35;
  word-break: break-word;
  text-align: center;
}

.item-key {
  max-width: 100%;
  font-size: 10px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: center;
}

.item-edit {
  position: absolute;
  top: 2px;
  right: 2px;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  color: var(--text-3);
  opacity: 0.42;
  transition: opacity 0.16s var(--ease), background-color 0.16s var(--ease), color 0.16s var(--ease);
}

.item-edit:hover {
  background: var(--bg-card);
  color: var(--text);
}

.item-card:hover .item-edit,
.item-edit:focus-visible {
  opacity: 1;
}

.link-danger {
  display: block;
  width: 100%;
  margin-top: var(--sp-3);
  padding: var(--sp-2) 0;
  font-size: 13px;
  color: var(--danger);
  text-align: center;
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

.field-value {
  font-size: 14px;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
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
  color: var(--danger);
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
</style>
