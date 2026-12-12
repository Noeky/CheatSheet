<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { withBase } from 'vitepress';
import ddlData from '../../data/ddls.json';

interface DdlItem {
  course: string;
  semester: string;
  className: string;
  teacher: string;
  schedule: string;
  title: string;
  type: string;
  due: string;
  dueIso: string;
  timestamp: number;
  location: string;
  note: string;
  link: string;
  repoPath: string;
}

const props = withDefaults(
  defineProps<{
    compact?: boolean;
    courseFilter?: string;
  }>(),
  {
    compact: false,
    courseFilter: ''
  }
);

const allItems = (ddlData?.items ?? []) as DdlItem[];
const nowMs = ref<number>(
  ddlData?.generatedAt ? new Date(ddlData.generatedAt).getTime() : 0
);

onMounted(() => {
  nowMs.value = Date.now();
});

const selectedCourse = ref<string>(props.courseFilter || 'all');
const selectedClass = ref<string>('all');
const selectedType = ref<string>('all');
const hideExpired = ref<boolean>(true);

watch(
  () => props.courseFilter,
  (val) => {
    selectedCourse.value = val || 'all';
    selectedClass.value = 'all';
  }
);

const courseOptions = computed(() => {
  const set = new Set<string>();
  for (const item of allItems) {
    if (item.course) set.add(item.course);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN'));
});

function classLabel(item: DdlItem): string {
  return [item.className, item.teacher].filter(Boolean).join(' · ') || '默认班';
}

const classOptions = computed(() => {
  const set = new Set<string>();
  for (const item of allItems) {
    if (selectedCourse.value !== 'all' && item.course !== selectedCourse.value) {
      continue;
    }
    set.add(classLabel(item));
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN'));
});

watch(selectedCourse, () => {
  if (selectedClass.value !== 'all' && !classOptions.value.includes(selectedClass.value)) {
    selectedClass.value = 'all';
  }
});

const typeOptions = computed(() => {
  const defaults = ['大作业', '考试', '平时作业', '实验', '其他'];
  const set = new Set<string>(defaults);
  for (const item of allItems) {
    if (item.type) set.add(item.type);
  }
  return Array.from(set);
});

function getBeijingDayStart(ms: number): number {
  const offset = 8 * 60 * 60 * 1000;
  const d = new Date(ms + offset);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - offset;
}

function getCountdownInfo(item: DdlItem) {
  const diff = item.timestamp - nowMs.value;
  if (diff < 0) {
    return { text: '已过期', level: 'expired', expired: true };
  }

  const todayStart = getBeijingDayStart(nowMs.value);
  const targetDayStart = getBeijingDayStart(item.timestamp);
  const days = Math.round((targetDayStart - todayStart) / (24 * 60 * 60 * 1000));

  if (days <= 0) {
    return { text: '今天截止', level: 'urgent', expired: false };
  }
  if (days <= 3) {
    return { text: `还剩 ${days} 天`, level: 'soon', expired: false };
  }
  return { text: `还剩 ${days} 天`, level: 'normal', expired: false };
}

const filteredItems = computed(() => {
  const list = allItems.filter((item) => {
    const expired = item.timestamp < nowMs.value;
    if ((props.compact || hideExpired.value) && expired) return false;
    if (selectedCourse.value !== 'all' && item.course !== selectedCourse.value) return false;
    if (selectedClass.value !== 'all' && classLabel(item) !== selectedClass.value) return false;
    if (selectedType.value !== 'all' && item.type !== selectedType.value) return false;
    return true;
  });

  return props.compact ? list.slice(0, 6) : list;
});
</script>

<template>
  <div class="ddl-dashboard">
    <div v-if="!compact" class="ddl-toolbar">
      <div v-if="!courseFilter" class="ddl-filter-group">
        <label for="ddl-course">课程</label>
        <select id="ddl-course" v-model="selectedCourse" class="ddl-select">
          <option value="all">全部课程</option>
          <option v-for="c in courseOptions" :key="c" :value="c">{{ c }}</option>
        </select>
      </div>

      <div class="ddl-filter-group">
        <label for="ddl-class">教学班 / 教师</label>
        <select id="ddl-class" v-model="selectedClass" class="ddl-select">
          <option value="all">全部教学班</option>
          <option v-for="cls in classOptions" :key="cls" :value="cls">{{ cls }}</option>
        </select>
      </div>

      <div class="ddl-filter-group">
        <label for="ddl-type">类型</label>
        <select id="ddl-type" v-model="selectedType" class="ddl-select">
          <option value="all">全部类型</option>
          <option v-for="t in typeOptions" :key="t" :value="t">{{ t }}</option>
        </select>
      </div>

      <label class="ddl-toggle">
        <input v-model="hideExpired" type="checkbox" />
        <span>隐藏已过期</span>
      </label>
    </div>

    <div v-if="!compact" class="ddl-summary-bar">
      <span>共显示 {{ filteredItems.length }} 项（总收录 {{ allItems.length }} 项）</span>
      <span>时间均按北京时间（UTC+8）计算</span>
    </div>

    <div v-if="filteredItems.length > 0" class="ddl-list">
      <div
        v-for="(item, idx) in filteredItems"
        :key="`${item.link}-${item.title}-${idx}`"
        class="ddl-card"
        :class="{ 'is-expired': getCountdownInfo(item).expired }"
      >
        <div class="ddl-card-main">
          <div class="ddl-card-header">
            <span class="ddl-course-tag">{{ item.course }} · {{ classLabel(item) }}</span>
            <span class="ddl-type-tag">{{ item.type }}</span>
          </div>
          <a class="ddl-title" :href="withBase(item.link)">{{ item.title }}</a>
          <div class="ddl-meta">
            <span v-if="item.location">📍 {{ item.location }}</span>
            <span v-if="item.note">📝 {{ item.note }}</span>
          </div>
        </div>

        <div class="ddl-card-side">
          <span class="ddl-badge" :class="getCountdownInfo(item).level">
            {{ getCountdownInfo(item).text }}
          </span>
          <span class="ddl-due-text">{{ item.due }}</span>
        </div>
      </div>
    </div>

    <div v-else class="ddl-empty">
      <p>
        当前暂无 DDL，
        <a
          href="https://github.com/Noeky/CheatSheet/issues/new?template=submit-material.yml"
          target="_blank"
          rel="noopener noreferrer"
        >点此补充</a>。
      </p>
    </div>
  </div>
</template>
