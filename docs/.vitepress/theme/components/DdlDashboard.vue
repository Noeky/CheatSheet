<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { withBase } from 'vitepress';
import ddlData from '../../data/ddls.json';
import ddlApiConfig from '../ddl-api.json';

interface DdlItem {
  id?: string;
  course: string;
  semester?: string;
  className?: string;
  teacher?: string;
  schedule?: string;
  title: string;
  type: string;
  due: string;
  dueIso: string;
  timestamp: number;
  location?: string;
  note?: string;
  link?: string;
  repoPath?: string;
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

const apiBaseUrl = String(ddlApiConfig?.apiBaseUrl || '')
  .trim()
  .replace(/\/+$/, '');

const staticItems = (ddlData?.items ?? []) as DdlItem[];
const liveItems = ref<DdlItem[]>([]);
const nowMs = ref<number>(
  ddlData?.generatedAt ? new Date(ddlData.generatedAt).getTime() : 0
);

const showForm = ref(false);
const submitting = ref(false);
const formError = ref('');
const formSuccess = ref('');

const form = reactive({
  course: props.courseFilter || '',
  className: '',
  teacher: '',
  title: '',
  type: '大作业',
  dueDate: '',
  dueTime: '23:59',
  location: '',
  note: '',
  passcode: ''
});

onMounted(async () => {
  nowMs.value = Date.now();
  if (!apiBaseUrl) return;

  try {
    const res = await fetch(`${apiBaseUrl}/api/ddls`);
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data?.items)) {
      liveItems.value = data.items;
    }
  } catch {
    // Keep static DDLs if network/API is temporarily unavailable
  }
});

const allItems = computed(() => {
  const merged = new Map<string, DdlItem>();
  for (const item of [...staticItems, ...liveItems.value]) {
    if (!item || !item.course || !item.title || !item.due) continue;
    const key = [
      item.course.trim(),
      (item.className || '').trim(),
      (item.teacher || '').trim(),
      item.title.trim(),
      item.due.trim()
    ].join('|');
    if (!merged.has(key)) {
      merged.set(key, item);
    }
  }
  return Array.from(merged.values()).sort(
    (a, b) => a.timestamp - b.timestamp || a.course.localeCompare(b.course, 'zh-CN')
  );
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
    if (val) form.course = val;
  }
);

const courseOptions = computed(() => {
  const set = new Set<string>();
  for (const item of allItems.value) {
    if (item.course) set.add(item.course);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN'));
});

function classLabel(item: DdlItem): string {
  return [item.className, item.teacher].filter(Boolean).join(' · ') || '默认班';
}

const classOptions = computed(() => {
  const set = new Set<string>();
  for (const item of allItems.value) {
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

const typeOptions = ['大作业', '考试', '平时作业', '实验', '其他'];

const availableTypes = computed(() => {
  const set = new Set<string>(typeOptions);
  for (const item of allItems.value) {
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
  const list = allItems.value.filter((item) => {
    const expired = item.timestamp < nowMs.value;
    if ((props.compact || hideExpired.value) && expired) return false;
    if (selectedCourse.value !== 'all' && item.course !== selectedCourse.value) return false;
    if (selectedClass.value !== 'all' && classLabel(item) !== selectedClass.value) return false;
    if (selectedType.value !== 'all' && item.type !== selectedType.value) return false;
    return true;
  });

  return props.compact ? list.slice(0, 6) : list;
});

function toggleForm() {
  showForm.value = !showForm.value;
  formError.value = '';
  formSuccess.value = '';
}

async function handleSubmit() {
  formError.value = '';
  formSuccess.value = '';

  if (!apiBaseUrl) {
    formError.value = '在线提交接口尚未启用，请联系维护同学配置接口地址。';
    return;
  }

  const course = form.course.trim();
  const title = form.title.trim();
  const dueDate = form.dueDate.trim();
  const dueTime = form.dueTime.trim();

  if (!course || !title || !dueDate) {
    formError.value = '请填写课程名称、事项名称和截止日期。';
    return;
  }

  if (!form.passcode) {
    formError.value = '请输入班级口令。';
    return;
  }

  const due = dueTime ? `${dueDate} ${dueTime}` : dueDate;
  submitting.value = true;

  try {
    const res = await fetch(`${apiBaseUrl}/api/ddls`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        course,
        className: form.className.trim(),
        teacher: form.teacher.trim(),
        title,
        type: form.type,
        due,
        location: form.location.trim(),
        note: form.note.trim(),
        passcode: form.passcode
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      formError.value = data?.error || `提交失败（${res.status}）`;
      return;
    }

    if (data?.item) {
      liveItems.value = [...liveItems.value, data.item];
    }

    form.title = '';
    form.dueDate = '';
    form.dueTime = '23:59';
    form.location = '';
    form.note = '';
    form.passcode = '';
    formSuccess.value = '添加成功！';
    showForm.value = false;
  } catch {
    formError.value = '网络请求失败，请稍后重试。';
  } finally {
    submitting.value = false;
  }
}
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
        <label for="ddl-class">教学班</label>
        <select id="ddl-class" v-model="selectedClass" class="ddl-select">
          <option value="all">全部教学班</option>
          <option v-for="cls in classOptions" :key="cls" :value="cls">{{ cls }}</option>
        </select>
      </div>

      <div class="ddl-filter-group">
        <label for="ddl-type">类型</label>
        <select id="ddl-type" v-model="selectedType" class="ddl-select">
          <option value="all">全部类型</option>
          <option v-for="t in availableTypes" :key="t" :value="t">{{ t }}</option>
        </select>
      </div>

      <div class="ddl-toolbar-right">
        <label class="ddl-toggle">
          <input v-model="hideExpired" type="checkbox" />
          <span>隐藏已过期</span>
        </label>

        <button type="button" class="ddl-add-btn" @click="toggleForm">
          {{ showForm ? '收起' : '+ 添加 DDL' }}
        </button>
      </div>
    </div>

    <div v-if="formSuccess" class="ddl-feedback success">
      {{ formSuccess }}
    </div>

    <form v-if="!compact && showForm" class="ddl-form" @submit.prevent="handleSubmit">
      <div class="ddl-form-grid">
        <div class="ddl-field">
          <label for="f-course">课程名称 *</label>
          <input id="f-course" v-model="form.course" type="text" maxlength="60" placeholder="例如：线性代数" required />
        </div>

        <div class="ddl-field">
          <label for="f-class">教学班</label>
          <input id="f-class" v-model="form.className" type="text" maxlength="30" placeholder="例如：01班" />
        </div>

        <div class="ddl-field">
          <label for="f-teacher">任课教师</label>
          <input id="f-teacher" v-model="form.teacher" type="text" maxlength="30" placeholder="例如：张老师" />
        </div>

        <div class="ddl-field">
          <label for="f-title">事项名称 *</label>
          <input id="f-title" v-model="form.title" type="text" maxlength="80" placeholder="例如：期中大作业" required />
        </div>

        <div class="ddl-field">
          <label for="f-type">类型</label>
          <select id="f-type" v-model="form.type">
            <option v-for="t in typeOptions" :key="t" :value="t">{{ t }}</option>
          </select>
        </div>

        <div class="ddl-field ddl-field-row">
          <div>
            <label for="f-date">截止日期 *</label>
            <input id="f-date" v-model="form.dueDate" type="date" required />
          </div>
          <div>
            <label for="f-time">时间</label>
            <input id="f-time" v-model="form.dueTime" type="time" />
          </div>
        </div>

        <div class="ddl-field">
          <label for="f-location">地点 / 提交方式</label>
          <input id="f-location" v-model="form.location" type="text" maxlength="80" placeholder="例如：教学网 / 二教 101" />
        </div>

        <div class="ddl-field">
          <label for="f-note">备注</label>
          <input id="f-note" v-model="form.note" type="text" maxlength="200" placeholder="选填" />
        </div>

        <div class="ddl-field">
          <label for="f-passcode">班级口令 *</label>
          <input id="f-passcode" v-model="form.passcode" type="password" placeholder="输入班级口令" required />
        </div>
      </div>

      <div v-if="formError" class="ddl-feedback error">
        {{ formError }}
      </div>

      <div class="ddl-form-actions">
        <button type="submit" class="ddl-submit-btn" :disabled="submitting">
          {{ submitting ? '提交中...' : '确认添加' }}
        </button>
      </div>
    </form>

    <div v-if="!compact" class="ddl-summary-bar">
      <span>共显示 {{ filteredItems.length }} 项（总计 {{ allItems.length }} 项）</span>
    </div>

    <div v-if="filteredItems.length > 0" class="ddl-list">
      <div
        v-for="(item, idx) in filteredItems"
        :key="item.id || `${item.course}-${item.title}-${item.due}-${idx}`"
        class="ddl-card"
        :class="{ 'is-expired': getCountdownInfo(item).expired }"
      >
        <div class="ddl-card-main">
          <div class="ddl-card-header">
            <span class="ddl-course-tag">{{ item.course }} · {{ classLabel(item) }}</span>
            <span class="ddl-type-tag">{{ item.type }}</span>
          </div>
          <a v-if="item.link" class="ddl-title" :href="withBase(item.link)">{{ item.title }}</a>
          <span v-else class="ddl-title ddl-title-static">{{ item.title }}</span>
          <div v-if="item.location || item.note" class="ddl-meta">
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
      <p>当前暂无 DDL。</p>
    </div>
  </div>
</template>
