<script setup>
import { computed, onMounted, ref } from 'vue';
import { useAppStore } from '../stores/app';
import { api } from '../api';
import SheetModal from '../components/SheetModal.vue';
import StatusBlock from '../components/StatusBlock.vue';
import PeriodSection from '../components/PeriodSection.vue';
import ProgressBar from '../components/ProgressBar.vue';
import AnimatedNumber from '../components/AnimatedNumber.vue';
import { dateLabel, shortDate, weekName } from '../utils/date';
import { fillPeriods } from '../utils/periods';

const store = useAppStore();

const records = computed(() => store.records);
const detailOpen = ref(false);
const detail = ref(null);
const loadingDetail = ref(false);

onMounted(() => {
  store.loadRecords().catch(() => {});
});

const detailTitle = computed(() => (detail.value ? dateLabel(detail.value.date) : ''));

// 记录详情也按模板补齐五段，当年缺的段显示为空票根
const detailPeriods = computed(() => (detail.value ? fillPeriods(store.periods, detail.value.periods) : []));

async function open(record) {
  detailOpen.value = true;
  loadingDetail.value = true;
  detail.value = null;
  try {
    detail.value = await api.getRecord(record.id);
  } finally {
    loadingDetail.value = false;
  }
}
</script>

<template>
  <div class="page">
    <header class="page-head">
      <h1 class="page-title">记录</h1>
      <span class="page-meta"><AnimatedNumber :value="records.length" /> 天</span>
    </header>

    <div v-if="!store.ready" class="sk-stack">
      <div class="sk" style="height: 24px; width: 40%; margin: 0 auto 18px" />
      <div v-for="i in 6" :key="i" class="sk" style="height: 56px" />
    </div>

    <div v-else-if="!records.length" class="empty">还没有记录</div>

    <ul v-else class="rec-list">
      <li v-for="r in records" :key="r.id" class="rec-row" @click="open(r)">
        <div class="rec-date">
          <span class="rec-day">{{ shortDate(r.date) }}</span>
          <span class="rec-week">{{ weekName(r.date) }}</span>
        </div>
        <div class="rec-blocks">
          <StatusBlock v-for="p in r.periods" :key="p.periodKey" :status="p.status" :size="22" :label="p.name" />
        </div>
      </li>
    </ul>

    <SheetModal v-model="detailOpen" :title="detailTitle" @request-close="detailOpen = false">
      <div v-if="loadingDetail" class="loading">加载中</div>

      <template v-else-if="detail">
        <div class="detail-overall">
          <div class="detail-meta">
            <span>{{ detail.progress.done }} / {{ detail.progress.total }}</span>
            <span class="detail-archived">{{ detail.archivedBy === 'auto' ? '超时归档' : '已归档' }}</span>
          </div>
          <ProgressBar :done="detail.progress.done" :total="detail.progress.total" :height="4" />
        </div>

        <PeriodSection
          v-for="(p, i) in detailPeriods"
          :key="p.id || p.periodKey"
          :period="p"
          :index="i + 1"
          :placeholder="!!p.placeholder"
          readonly
        />
      </template>
    </SheetModal>
  </div>
</template>

<style scoped>
.rec-list {
  border-top: 1px solid var(--line);
}

.rec-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  min-height: 64px;
  padding: var(--sp-3) 0;
  border-bottom: 1px solid var(--line);
  cursor: pointer;
  transition: opacity 0.16s var(--ease);
}

.rec-row:active {
  opacity: 0.6;
}

.rec-date {
  display: flex;
  align-items: baseline;
  gap: var(--sp-2);
}

.rec-day {
  flex: none;
  min-width: 68px;
  font-size: 15px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.rec-week {
  flex: none;
  min-width: 30px;
  font-size: 12px;
  color: var(--text-3);
  text-align: left;
}

.rec-blocks {
  display: flex;
  gap: 6px;
}

.detail-overall {
  padding: var(--sp-2) 0 var(--sp-4);
  margin-bottom: var(--sp-1);
  border-bottom: 1px solid var(--line);
}

.detail-meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--sp-2);
  font-size: 13px;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}

.detail-archived {
  font-size: 12px;
  color: var(--text-3);
}
/* ===== 桌面端：两列卡片网格 ===== */
@media (min-width: 1024px) {
  .rec-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--sp-2);
  }

  .rec-row {
    min-height: 60px;
    padding: 0 var(--sp-4);
    border-radius: var(--r-md);
    background: var(--bg-card);
  }
}
</style>
