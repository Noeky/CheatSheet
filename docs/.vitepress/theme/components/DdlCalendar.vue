<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';

interface CalendarDdlItem {
  title: string;
  type?: string;
  due: string;
  timestamp: number;
}

const props = defineProps<{
  items: CalendarDdlItem[];
  selectedDate: string;
  nowMs: number;
}>();

const emit = defineEmits<{
  (e: 'select-date', dateStr: string): void;
}>();

function getBeijingParts(ms: number) {
  const offset = 8 * 60 * 60 * 1000;
  const d = new Date((ms || Date.now()) + offset);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate()
  };
}

function formatYmd(year: number, monthZeroBased: number, day: number): string {
  const m = String(monthZeroBased + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

const initialParts = getBeijingParts(props.nowMs);
const viewYear = ref<number>(initialParts.year);
const viewMonth = ref<number>(initialParts.month);

onMounted(() => {
  const nowParts = getBeijingParts(Date.now());
  viewYear.value = nowParts.year;
  viewMonth.value = nowParts.month;
});

const todayStr = computed(() => {
  const p = getBeijingParts(props.nowMs);
  return formatYmd(p.year, p.month, p.day);
});

const monthTitle = computed(() => `${viewYear.value}年 ${viewMonth.value + 1}月`);

const weekHeaders = ['一', '二', '三', '四', '五', '六', '日'];

function getBeijingDayStart(ms: number): number {
  const offset = 8 * 60 * 60 * 1000;
  const d = new Date(ms + offset);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - offset;
}

function getItemLevel(item: CalendarDdlItem): 'urgent' | 'soon' | 'normal' | 'expired' {
  if (item.timestamp < props.nowMs) return 'expired';
  const todayStart = getBeijingDayStart(props.nowMs);
  const targetStart = getBeijingDayStart(item.timestamp);
  const days = Math.round((targetStart - todayStart) / (24 * 60 * 60 * 1000));
  if (days <= 0) return 'urgent';
  if (days <= 3) return 'soon';
  return 'normal';
}

const levelRank: Record<'urgent' | 'soon' | 'normal' | 'expired', number> = {
  urgent: 4,
  soon: 3,
  normal: 2,
  expired: 1
};

const dateMap = computed(() => {
  const map = new Map<
    string,
    {
      count: number;
      level: 'urgent' | 'soon' | 'normal' | 'expired';
      tooltip: string;
    }
  >();

  for (const item of props.items) {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(item.due || '').trim());
    if (!match) continue;
    const dateKey = match[1];
    const level = getItemLevel(item);
    const line = item.type ? `[${item.type}] ${item.title}` : item.title;

    const existing = map.get(dateKey);
    if (!existing) {
      map.set(dateKey, { count: 1, level, tooltip: line });
    } else {
      existing.count += 1;
      if (levelRank[level] > levelRank[existing.level]) {
        existing.level = level;
      }
      existing.tooltip = `${existing.tooltip}\n${line}`;
    }
  }

  return map;
});

interface CalendarCell {
  dateStr: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  info?: {
    count: number;
    level: 'urgent' | 'soon' | 'normal' | 'expired';
    tooltip: string;
  };
}

const cells = computed<CalendarCell[]>(() => {
  const year = viewYear.value;
  const month = viewMonth.value;
  const firstDayOfWeek = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7; // Mon=0..Sun=6
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const prevMonthDays = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const result: CalendarCell[] = [];

  for (let i = firstDayOfWeek - 1; i >= 0; i -= 1) {
    const day = prevMonthDays - i;
    const prevDate = new Date(Date.UTC(year, month - 1, day));
    const dateStr = formatYmd(prevDate.getUTCFullYear(), prevDate.getUTCMonth(), day);
    result.push({
      dateStr,
      day,
      inMonth: false,
      isToday: dateStr === todayStr.value,
      isSelected: dateStr === props.selectedDate,
      info: dateMap.value.get(dateKeySafe(dateStr))
    });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateStr = formatYmd(year, month, day);
    result.push({
      dateStr,
      day,
      inMonth: true,
      isToday: dateStr === todayStr.value,
      isSelected: dateStr === props.selectedDate,
      info: dateMap.value.get(dateStr)
    });
  }

  let nextDay = 1;
  while (result.length < 42) {
    const nextDate = new Date(Date.UTC(year, month + 1, nextDay));
    const dateStr = formatYmd(nextDate.getUTCFullYear(), nextDate.getUTCMonth(), nextDay);
    result.push({
      dateStr,
      day: nextDay,
      inMonth: false,
      isToday: dateStr === todayStr.value,
      isSelected: dateStr === props.selectedDate,
      info: dateMap.value.get(dateStr)
    });
    nextDay += 1;
  }

  return result;
});

function dateKeySafe(s: string) {
  return s;
}

function prevMonth() {
  if (viewMonth.value === 0) {
    viewYear.value -= 1;
    viewMonth.value = 11;
  } else {
    viewMonth.value -= 1;
  }
}

function nextMonth() {
  if (viewMonth.value === 11) {
    viewYear.value += 1;
    viewMonth.value = 0;
  } else {
    viewMonth.value += 1;
  }
}

function goToday() {
  const p = getBeijingParts(props.nowMs || Date.now());
  viewYear.value = p.year;
  viewMonth.value = p.month;
}

function handleCellClick(cell: CalendarCell) {
  emit('select-date', cell.isSelected ? '' : cell.dateStr);
}
</script>

<template>
  <aside class="ddl-calendar" aria-label="DDL 日历">
    <div class="ddl-cal-header">
      <span class="ddl-cal-title">{{ monthTitle }}</span>
      <div class="ddl-cal-nav">
        <button type="button" class="ddl-cal-btn" aria-label="上一月" @click="prevMonth">‹</button>
        <button type="button" class="ddl-cal-btn today" @click="goToday">今天</button>
        <button type="button" class="ddl-cal-btn" aria-label="下一月" @click="nextMonth">›</button>
      </div>
    </div>

    <div class="ddl-cal-weekdays">
      <span v-for="w in weekHeaders" :key="w" class="ddl-cal-weekday">{{ w }}</span>
    </div>

    <div class="ddl-cal-grid">
      <button
        v-for="cell in cells"
        :key="cell.dateStr"
        type="button"
        class="ddl-cal-cell"
        :class="{
          'out-month': !cell.inMonth,
          'is-today': cell.isToday,
          'is-selected': cell.isSelected,
          'has-ddl': Boolean(cell.info)
        }"
        :title="cell.info ? cell.info.tooltip : cell.dateStr"
        @click="handleCellClick(cell)"
      >
        <span class="ddl-cal-day">{{ cell.day }}</span>
        <span
          v-if="cell.info"
          class="ddl-cal-dot"
          :class="cell.info.level"
        />
      </button>
    </div>

    <div class="ddl-cal-footer">
      <div class="ddl-cal-legend">
        <span><i class="dot urgent" />临近</span>
        <span><i class="dot normal" />待办</span>
        <span><i class="dot expired" />已过</span>
      </div>
      <button
        v-if="selectedDate"
        type="button"
        class="ddl-cal-clear"
        @click="emit('select-date', '')"
      >
        {{ selectedDate }} ×
      </button>
    </div>
  </aside>
</template>
