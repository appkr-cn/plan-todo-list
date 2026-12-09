<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useAppStore } from '../stores/app';
import PeriodSection from '../components/PeriodSection.vue';
import VoidShredder from '../components/VoidShredder.vue';
import AnimatedNumber from '../components/AnimatedNumber.vue';
import { dateLabel } from '../utils/date';
import { fillPeriods } from '../utils/periods';

const store = useAppStore();
const router = useRouter();

const archiveConfirm = ref(false);
const voidAllConfirm = ref(false);
const busy = ref(false);
const toast = ref('');

const schedule = computed(() => store.todaySchedule);
// 五个时段始终都在：库里缺的段补一张空票根，只做展示，补全入口在首页
const viewPeriods = computed(() => fillPeriods(store.periods, schedule.value?.periods));
const progress = computed(() => schedule.value?.progress || { done: 0, total: 0, status: 'empty' });
const percent = computed(() =>
  progress.value.total ? Math.round((progress.value.done / progress.value.total) * 100) : 0
);
const remaining = computed(() => progress.value.total - progress.value.done);
const archived = computed(() => schedule.value?.status === 'done');
// 全部做完（或已归档）之后不再允许逐段作废
const sealed = computed(
  () => archived.value || (progress.value.total > 0 && progress.value.done >= progress.value.total)
);
const allVoided = computed(
  () => !!schedule.value?.periods.length && schedule.value.periods.every((p) => p.voided)
);

const noteTimers = new Map();

// 作废瞬间的碎纸机特效：每次重挂一份，动画才能从头播
const shredding = ref(false);
const shredKey = ref(0);
let shredTimer;

function playShred() {
  clearTimeout(shredTimer);
  shredKey.value += 1;
  shredding.value = true;
  shredTimer = setTimeout(() => {
    shredding.value = false;
  }, 2100);
}

// 五段全作废：停 2 秒，把这份日程整份清掉，页面回到空态
const purging = ref(false);
let purgeTimer;

watch(
  allVoided,
  (v) => {
    clearTimeout(purgeTimer);
    purging.value = false;
    if (!v || archived.value || !schedule.value) return;

    purging.value = true;
    purgeTimer = setTimeout(async () => {
      const id = schedule.value?.id;
      purging.value = false;
      if (!id) return;
      try {
        await store.removeToday(id);
      } catch (e) {
        flash(e.message || '清除失败');
      }
    }, 2000);
  },
  { immediate: true }
);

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

async function onVoid(periodId, voided) {
  if (!schedule.value || busy.value || archived.value) return;
  try {
    await store.voidPeriod(schedule.value.id, periodId, voided);
    flash(voided ? '该时段已作废' : '已撤销作废');
  } catch (e) {
    flash(e.message || '操作失败');
  }
}

async function doVoidAll() {
  if (!schedule.value || busy.value) return;
  const next = !allVoided.value;
  busy.value = true;
  try {
    await store.voidAll(schedule.value.id, next);
    voidAllConfirm.value = false;
    if (next) playShred();
    flash(next ? '今日已作废' : '已撤销今日作废');
  } catch (e) {
    flash(e.message || '操作失败');
  } finally {
    busy.value = false;
  }
}

function onNote(periodId, value) {  const target = schedule.value?.periods.find((p) => p.id === periodId);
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
  clearTimeout(purgeTimer);
  clearTimeout(shredTimer);
});
</script>

<template>
  <div class="page page-form">
    <div v-if="!store.ready" class="sk-stack">
      <div class="sk" style="height: 24px; width: 40%; margin: 0 auto 18px" />
      <div v-for="i in 5" :key="i" class="sk" style="height: 98px" />
    </div>

    <template v-else>
      <header class="page-head">
        <h1 class="page-title">日程</h1>
        <span class="page-meta">{{ dateLabel(store.today) }}</span>
      </header>

      <div v-if="purging" class="purge-bar">
        <span>整日已作废，两秒后清除这份日程</span>
        <span class="purge-line" aria-hidden="true" />
      </div>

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
            v-for="(period, i) in viewPeriods"
            :key="period.id || period.periodKey"
            :period="period"
            :index="i + 1"
            :lock-items="archived"
            :locked="sealed"
            :placeholder="!!period.placeholder"
            @toggle="onToggle"
            @note="onNote"
            @void="onVoid"
            @void-start="playShred"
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
              <span class="finish-count">
                <template v-if="progress.total"><AnimatedNumber :value="progress.done" /> / {{ progress.total }}</template>
                <template v-else>VOID</template>
              </span>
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

          <div v-if="!archived" class="void-all">
            <template v-if="voidAllConfirm">
              <span class="void-ask">作废今日全部时段？作废后不计入完成度</span>
              <div class="void-confirm">
                <button class="void-link is-yes" type="button" :disabled="busy" @click="doVoidAll">确认作废</button>
                <button class="void-link is-plain" type="button" @click="voidAllConfirm = false">取消</button>
              </div>
            </template>
            <button
              v-else
              class="void-link is-plain"
              type="button"
              @click="allVoided ? doVoidAll() : (voidAllConfirm = true)"
            >
              {{ allVoided ? '撤销今日作废' : '作废今日' }}
            </button>
          </div>
        </div>
      </template>

      <Transition name="fade">
        <div v-if="toast" class="toast">{{ toast }}</div>
      </Transition>

      <VoidShredder :key="shredKey" :show="shredding" />
    </template>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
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

/* 整日作废：藏在完成按钮下面的一行小字，先点开再确认 */
.void-all {
  margin-top: var(--sp-4);
  text-align: center;
}

.void-ask {
  display: block;
  margin-bottom: var(--sp-2);
  color: var(--text-3);
  font-size: 12px;
}

.void-confirm {
  display: flex;
  justify-content: center;
  gap: var(--sp-5);
}

.void-link {
  padding: 2px 0;
  border: 0;
  border-bottom: 1px dashed var(--line-strong);
  background: none;
  color: var(--text-3);
  font-size: 12px;
  cursor: pointer;
}

.void-link.is-plain {
  border-bottom-color: var(--line);
}

/* 清场倒计时：页头下一行小字 + 一条两秒收完的细线 */
.purge-bar {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  margin: -4px 0 14px;
  color: var(--text-3);
  font-size: 11.5px;
  letter-spacing: 0.02em;
}

.purge-line {
  display: block;
  width: 112px;
  height: 1px;
  background: var(--line-strong);
  transform-origin: left center;
  animation: purge-line 2s linear forwards;
}

@keyframes purge-line {
  from {
    transform: scaleX(1);
  }
  to {
    transform: scaleX(0);
  }
}

.void-link.is-yes {
  border-bottom-color: rgba(196, 54, 42, 0.5);
  color: var(--danger);
}

.void-link:disabled {
  opacity: 0.5;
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

/* 空态占满页头以下的剩余高度，内容在窗口里上下居中，且不画外框 */
.empty {
  flex: 1;
  justify-content: center;
  padding: 0 0 8px;
}

:root[data-theme='paper'] .empty {
  padding: 0 0 8px;
  border: 0;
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
/* ===== 桌面端：底栏胶囊留出空间 ===== */
@media (min-width: 1024px) {
  .page {
    padding-top: var(--sp-8);
    padding-bottom: 140px;
  }

  /* 宽屏首屏留白收紧：标题到首张卡片的距离减半 */
  .page-head {
    margin-bottom: 4px;
  }
}
</style>
