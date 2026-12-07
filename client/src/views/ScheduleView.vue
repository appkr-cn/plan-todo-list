<script setup>
import { computed, onBeforeUnmount, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAppStore } from '../stores/app';
import PeriodSection from '../components/PeriodSection.vue';
import AnimatedNumber from '../components/AnimatedNumber.vue';
import { dateLabel } from '../utils/date';

const store = useAppStore();
const router = useRouter();

const archiveConfirm = ref(false);
const busy = ref(false);
const toast = ref('');

const schedule = computed(() => store.todaySchedule);
const progress = computed(() => schedule.value?.progress || { done: 0, total: 0, status: 'empty' });
const percent = computed(() =>
  progress.value.total ? Math.round((progress.value.done / progress.value.total) * 100) : 0
);
const remaining = computed(() => progress.value.total - progress.value.done);
const archived = computed(() => schedule.value?.status === 'done');

const noteTimers = new Map();

function flash(message) {
  toast.value = message;
  clearTimeout(flash.timer);
  flash.timer = setTimeout(() => {
    toast.value = '';
  }, 2200);
}

async function onToggle(itemId, done) {
  if (!schedule.value || archived.value) return;
  await store.toggleItem(schedule.value.id, itemId, done);
  const after = store.todaySchedule;
  if (after && after.status === 'active' && after.progress.status === 'done' && after.progress.total > 0) {
    await store.archive(after.id, 'complete');
  }
}

function onNote(periodId, value) {
  const target = schedule.value?.periods.find((p) => p.id === periodId);
  if (target) target.note = value;

  clearTimeout(noteTimers.get(periodId));
  noteTimers.set(
    periodId,
    setTimeout(() => {
      if (!schedule.value) return;
      store.saveNote(schedule.value.id, periodId, value).catch(() => flash('总结保存失败'));
    }, 600)
  );
}

async function doArchive() {
  if (!schedule.value || busy.value) return;
  busy.value = true;
  try {
    await store.archive(schedule.value.id, 'manual');
    archiveConfirm.value = false;
    flash('已归入记录');
  } catch (e) {
    flash(e.message || '归档失败');
  } finally {
    busy.value = false;
  }
}

onBeforeUnmount(() => {
  noteTimers.forEach((t) => clearTimeout(t));
});
</script>

<template>
  <div class="page">
    <div v-if="!store.ready" class="sk-stack">
      <div class="sk" style="height: 24px; width: 40%; margin: 0 auto 18px" />
      <div v-for="i in 5" :key="i" class="sk" style="height: 98px" />
    </div>

    <template v-else>
      <header class="page-head">
        <h1 class="page-title">日程</h1>
        <span class="page-meta">{{ dateLabel(store.today) }}</span>
      </header>

      <div v-if="!schedule" class="empty">
        <p>今天还没有日程</p>
        <div class="empty-actions">
          <button class="btn btn-primary" type="button" @click="router.push('/')">去首页创建</button>
          <button class="btn btn-ghost" type="button" @click="router.push('/records')">查看历史记录</button>
        </div>
      </div>

      <template v-else>
        <div class="periods">
          <PeriodSection
            v-for="(period, i) in schedule.periods"
            :key="period.id"
            :period="period"
            :index="i + 1"
            :lock-items="archived"
            @toggle="onToggle"
            @note="onNote"
          />
        </div>

        <div class="finish">
          <div v-if="archived" class="archived">
            <span class="archived-dot" />
            已归入记录
          </div>

          <template v-else-if="!archiveConfirm">
            <button class="btn btn-primary btn-block finish-btn" type="button" @click="archiveConfirm = true">
              <span class="finish-fill" :style="{ width: `${percent}%` }" />
              <span class="finish-label">完成当日</span>
              <span class="finish-count"><AnimatedNumber :value="progress.done" /> / {{ progress.total }}</span>
            </button>
          </template>

          <template v-else>
            <p class="finish-tip">
              {{ remaining > 0 ? `还有 ${remaining} 项未完成，确认结束今天？` : '全部完成，确认归档？' }}
            </p>
            <div class="finish-actions">
              <button class="btn btn-ghost" type="button" @click="archiveConfirm = false">取消</button>
              <button class="btn btn-primary" type="button" :disabled="busy" @click="doArchive">
                确认归档
              </button>
            </div>
          </template>
        </div>
      </template>

      <Transition name="fade">
        <div v-if="toast" class="toast">{{ toast }}</div>
      </Transition>
    </template>
  </div>
</template>

<style scoped>
.page {
  padding-top: var(--sp-4);
  padding-bottom: calc(84px + env(safe-area-inset-bottom));
}

.periods {
  margin-top: var(--sp-3);
  border-top: 1px solid var(--line);
}

.finish {
  margin-top: var(--sp-4);
}

.finish .btn {
  height: 46px;
}

.finish-btn {
  position: relative;
  overflow: hidden;
  justify-content: space-between;
  padding: 0 var(--sp-5);
}

.finish-fill {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  background: currentColor;
  opacity: 0.22;
  transition: width 0.52s cubic-bezier(0.22, 1.08, 0.32, 1);
}

.finish-label,
.finish-count {
  position: relative;
  z-index: 1;
}

.finish-count {
  font-size: 13px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  opacity: 0.72;
}

.archived {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--sp-2);
  height: 52px;
  border-radius: var(--r-md);
  background: var(--accent-soft);
  color: var(--accent-ink);
  font-size: 14px;
  font-weight: 500;
}

.archived-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--accent);
}

.finish-tip {
  margin-bottom: var(--sp-3);
  font-size: 13px;
  color: var(--text-2);
  text-align: center;
}

.finish-actions {
  display: flex;
  gap: var(--sp-3);
}

.finish-actions .btn {
  flex: 1;
}

.finish-actions .btn-ghost {
  border: 1px solid var(--line);
}

.empty-actions {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  width: 100%;
  max-width: 260px;
}

.toast {
  position: fixed;
  left: 50%;
  bottom: calc(84px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  z-index: 60;
  padding: var(--sp-2) var(--sp-4);
  border-radius: 999px;
  background: rgba(24, 24, 24, 0.9);
  color: #fff;
  font-size: 13px;
  white-space: nowrap;
}
</style>
