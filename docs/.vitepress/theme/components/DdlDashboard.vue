<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { withBase } from 'vitepress';
import ddlData from '../../data/ddls.json';
import courseIndexData from '../../data/course-index.json';
import ddlApiConfig from '../class-api.json';
import DdlCalendar from './DdlCalendar.vue';

interface DdlItem {
  id?: string;
  title: string;
  category?: string;
  type: string;
  due: string;
  dueIso: string;
  timestamp: number;
  location?: string;
  note?: string;
  courseCode?: string;
  course?: string;
  semester?: string;
  className?: string;
  teacher?: string;
  schedule?: string;
  courseLink?: string;
  link?: string;
  repoPath?: string;
}

interface CourseIndexEntry {
  courseCode: string;
  course: string;
  semester?: string;
  className?: string;
  teacher?: string;
  link: string;
  repoPath?: string;
}

interface LiveCourseEntry {
  courseCode: string;
  course: string;
}

const props = withDefaults(
  defineProps<{
    compact?: boolean;
    courseFilter?: string;
    courseCodeFilter?: string;
  }>(),
  {
    compact: false,
    courseFilter: '',
    courseCodeFilter: ''
  }
);

const apiBaseUrl = String(ddlApiConfig?.apiBaseUrl || '')
  .trim()
  .replace(/\/+$/, '');

const staticItems = (ddlData?.items ?? []) as DdlItem[];
const courseIndex = (courseIndexData?.items ?? []) as CourseIndexEntry[];
const liveItems = ref<DdlItem[]>([]);
const liveCourses = ref<LiveCourseEntry[]>([]);
const nowMs = ref<number>(
  ddlData?.generatedAt ? new Date(ddlData.generatedAt).getTime() : 0
);

const categoryOptions = ['课程', '班级事务', '学业/教务', '活动报名', '其他'];
const typeOptions = ['大作业', '考试', '平时作业', '实验', '报名', '填报', '事务', '其他'];

const hasPresetCourse = computed(() => Boolean(props.courseFilter || props.courseCodeFilter));

const ADMIN_STORAGE_KEY = 'pku_class_admin_passcode';

const selectedDate = ref<string>('');
const showForm = ref(false);
const submitting = ref(false);
const formError = ref('');
const formSuccess = ref('');

const adminPasscode = ref('');
const showAdminPrompt = ref(false);
const adminInput = ref('');
const adminError = ref('');
const deletingId = ref('');

const form = reactive({
  title: '',
  category: hasPresetCourse.value ? '课程' : '班级事务',
  type: hasPresetCourse.value ? '大作业' : '事务',
  dueDate: '',
  dueTime: '23:59',
  courseCode: props.courseCodeFilter ? props.courseCodeFilter.toUpperCase() : '',
  course: props.courseFilter || '',
  teacher: '',
  className: '',
  location: '',
  note: '',
  passcode: ''
});

onMounted(async () => {
  nowMs.value = Date.now();

  if (typeof window !== 'undefined') {
    try {
      adminPasscode.value = sessionStorage.getItem(ADMIN_STORAGE_KEY) || '';
    } catch {
      // ignore storage errors
    }
  }

  if (!props.compact && typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('add') === '1') {
      showForm.value = true;
    }
    const qCode = (params.get('course_code') || '').trim().toUpperCase();
    const qCourse = (params.get('course') || '').trim();
    if (qCode || qCourse) {
      form.category = '课程';
      form.type = '大作业';
      if (qCode) form.courseCode = qCode;
      if (qCourse) form.course = qCourse;
    }
  }

  if (!apiBaseUrl) return;

  const [ddlRes, courseRes] = await Promise.allSettled([
    fetch(`${apiBaseUrl}/api/ddls`),
    fetch(`${apiBaseUrl}/api/courses`)
  ]);

  if (ddlRes.status === 'fulfilled' && ddlRes.value.ok) {
    try {
      const data = await ddlRes.value.json();
      if (Array.isArray(data?.items)) {
        liveItems.value = data.items;
      }
    } catch {
      // ignore
    }
  }

  if (courseRes.status === 'fulfilled' && courseRes.value.ok) {
    try {
      const data = await courseRes.value.json();
      if (Array.isArray(data?.items)) {
        liveCourses.value = data.items;
      }
    } catch {
      // ignore
    }
  }
});

const knownCourses = computed(() => {
  const map = new Map<string, { courseCode: string; course: string }>();
  for (const entry of courseIndex) {
    const code = String(entry.courseCode || '').trim().toUpperCase();
    const name = String(entry.course || '').trim();
    if (!code && !name) continue;
    const key = code || `NAME:${name}`;
    if (!map.has(key)) {
      map.set(key, { courseCode: code, course: name });
    }
  }
  for (const live of liveCourses.value) {
    const code = String(live.courseCode || '').trim().toUpperCase();
    const name = String(live.course || '').trim();
    if (!code) continue;
    if (!map.has(code)) {
      map.set(code, { courseCode: code, course: name });
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => a.course.localeCompare(b.course, 'zh-CN') || a.courseCode.localeCompare(b.courseCode, 'en')
  );
});

watch(
  () => form.courseCode,
  (val) => {
    const code = val.trim().toUpperCase();
    if (!code) return;
    const matched = knownCourses.value.find((c) => c.courseCode === code);
    if (matched && matched.course && !form.course.trim()) {
      form.course = matched.course;
    }
  }
);

watch(
  () => form.course,
  (val) => {
    const name = val.trim();
    if (!name || form.courseCode.trim()) return;
    const matches = knownCourses.value.filter((c) => c.course === name && c.courseCode);
    if (matches.length === 1) {
      form.courseCode = matches[0].courseCode;
    }
  }
);

function resolveCourseLink(item: DdlItem): string {
  if (item.courseLink) return item.courseLink;
  if (item.link) return item.link;

  const code = String(item.courseCode || '').trim().toUpperCase();
  const c = String(item.course || '').trim();
  if (!code && !c) return '';

  let candidates: CourseIndexEntry[] = [];
  if (code) {
    candidates = courseIndex.filter(
      (entry) => String(entry.courseCode || '').trim().toUpperCase() === code
    );
  }
  if (candidates.length === 0 && c) {
    candidates = courseIndex.filter((entry) => entry.course === c);
  }
  if (candidates.length === 0) return '';

  const cls = (item.className || '').trim();
  const t = (item.teacher || '').trim();

  const exact = candidates.find(
    (entry) => (entry.className || '') === cls && (entry.teacher || '') === t
  );
  if (exact) return exact.link;

  if (t) {
    const byTeacher = candidates.find((entry) => entry.teacher === t);
    if (byTeacher) return byTeacher.link;
  }

  if (cls) {
    const byClass = candidates.find((entry) => entry.className === cls);
    if (byClass) return byClass.link;
  }

  const courseRoot = candidates.find((entry) => !entry.className && !entry.teacher);
  return (courseRoot || candidates[0]).link;
}

function normalizeCategory(item: DdlItem): string {
  if (item.category) return item.category;
  return item.course || item.courseCode ? '课程' : '班级事务';
}

const allItems = computed(() => {
  const merged = new Map<string, DdlItem>();
  for (const item of [...staticItems, ...liveItems.value]) {
    if (!item || !item.title || !item.due) continue;
    const category = normalizeCategory(item);
    const courseCode = String(item.courseCode || '').trim().toUpperCase();
    const key = [
      category,
      courseCode,
      (item.course || '').trim(),
      (item.className || '').trim(),
      (item.teacher || '').trim(),
      item.title.trim(),
      item.due.trim()
    ].join('|');
    if (!merged.has(key)) {
      merged.set(key, {
        ...item,
        courseCode,
        category
      });
    }
  }
  return Array.from(merged.values()).sort(
    (a, b) => a.timestamp - b.timestamp || a.title.localeCompare(b.title, 'zh-CN')
  );
});

const selectedCategory = ref<string>('all');
const selectedCourse = ref<string>(props.courseFilter || 'all');
const selectedClass = ref<string>('all');
const selectedType = ref<string>('all');
const hideExpired = ref<boolean>(true);

watch(
  () => [props.courseFilter, props.courseCodeFilter],
  ([nameVal, codeVal]) => {
    selectedCourse.value = nameVal || 'all';
    selectedClass.value = 'all';
    if (nameVal || codeVal) {
      form.category = '课程';
      if (nameVal) form.course = nameVal;
      if (codeVal) form.courseCode = codeVal.toUpperCase();
    }
  }
);

watch(
  () => form.category,
  (cat) => {
    if (cat === '课程' && ['事务', '报名', '填报'].includes(form.type)) {
      form.type = '大作业';
    } else if (cat !== '课程' && ['大作业', '考试', '平时作业', '实验'].includes(form.type)) {
      form.type = '事务';
    }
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
  return [item.teacher, item.className].filter(Boolean).join(' · ');
}

const classOptions = computed(() => {
  const set = new Set<string>();
  for (const item of allItems.value) {
    if (!item.course && !item.courseCode) continue;
    if (selectedCourse.value !== 'all' && item.course !== selectedCourse.value) {
      continue;
    }
    const label = classLabel(item);
    if (label) set.add(label);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN'));
});

watch(selectedCategory, (cat) => {
  if (cat !== 'all' && cat !== '课程') {
    selectedCourse.value = 'all';
    selectedClass.value = 'all';
  }
});

watch(selectedCourse, () => {
  if (selectedClass.value !== 'all' && !classOptions.value.includes(selectedClass.value)) {
    selectedClass.value = 'all';
  }
});

const availableTypes = computed(() => {
  const set = new Set<string>(typeOptions);
  for (const item of allItems.value) {
    if (item.type) set.add(item.type);
  }
  return Array.from(set);
});

function badgeLabel(item: DdlItem): string {
  if (item.course || item.courseCode) {
    const head = item.course || item.courseCode || '';
    return [head, item.teacher, item.className].filter(Boolean).join(' · ');
  }
  return item.category || '其他';
}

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

function matchesPresetCourse(item: DdlItem): boolean {
  const targetCode = props.courseCodeFilter.trim().toUpperCase();
  const targetName = props.courseFilter.trim();
  if (!targetCode && !targetName) return true;

  const itemCode = String(item.courseCode || '').trim().toUpperCase();
  const itemName = String(item.course || '').trim();
  if (targetCode && itemCode) {
    return itemCode === targetCode;
  }
  if (targetName) {
    return itemName === targetName;
  }
  return false;
}

function itemDueDate(item: DdlItem): string {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(item.due || '').trim());
  return m ? m[1] : '';
}

const attributeFilteredItems = computed(() =>
  allItems.value.filter((item) => {
    if (hasPresetCourse.value && !matchesPresetCourse(item)) return false;
    if (
      !hasPresetCourse.value &&
      selectedCategory.value !== 'all' &&
      normalizeCategory(item) !== selectedCategory.value
    ) {
      return false;
    }
    if (!hasPresetCourse.value && selectedCourse.value !== 'all' && item.course !== selectedCourse.value) {
      return false;
    }
    if (selectedClass.value !== 'all' && classLabel(item) !== selectedClass.value) return false;
    if (selectedType.value !== 'all' && item.type !== selectedType.value) return false;
    return true;
  })
);

const filteredItems = computed(() => {
  const list = attributeFilteredItems.value.filter((item) => {
    if (selectedDate.value) {
      return itemDueDate(item) === selectedDate.value;
    }
    const expired = item.timestamp < nowMs.value;
    if ((props.compact || hideExpired.value) && expired) return false;
    return true;
  });

  return props.compact && !selectedDate.value ? list.slice(0, 6) : list;
});

function onSelectDate(dateStr: string) {
  selectedDate.value = dateStr;
}

function enableAdmin() {
  const code = adminInput.value.trim();
  if (!code) return;
  adminPasscode.value = code;
  adminInput.value = '';
  showAdminPrompt.value = false;
  adminError.value = '';
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(ADMIN_STORAGE_KEY, code);
    } catch {
      // ignore
    }
  }
}

function exitAdmin() {
  adminPasscode.value = '';
  adminError.value = '';
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.removeItem(ADMIN_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

async function deleteDdl(item: DdlItem) {
  if (!item.id || !apiBaseUrl || !adminPasscode.value) return;
  if (typeof window !== 'undefined' && !window.confirm(`确定删除「${item.title}」吗？`)) {
    return;
  }

  deletingId.value = item.id;
  adminError.value = '';
  try {
    const res = await fetch(`${apiBaseUrl}/api/ddls/${encodeURIComponent(item.id)}`, {
      method: 'DELETE',
      headers: {
        'X-Admin-Passcode': adminPasscode.value
      }
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 403) {
      exitAdmin();
      adminError.value = '管理员口令不正确，已退出管理模式。';
      return;
    }
    if (!res.ok) {
      adminError.value = data?.error || `删除失败（${res.status}）`;
      return;
    }
    liveItems.value = liveItems.value.filter((x) => x.id !== item.id);
  } catch {
    adminError.value = '删除请求失败，请稍后重试。';
  } finally {
    deletingId.value = '';
  }
}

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

  const title = form.title.trim();
  const dueDate = form.dueDate.trim();
  const dueTime = form.dueTime.trim();
  const isCourse = form.category === '课程';
  const courseCode = isCourse ? form.courseCode.trim().toUpperCase() : '';
  const course = isCourse ? form.course.trim() : '';

  if (!title || !dueDate) {
    formError.value = '请填写事项名称和截止日期。';
    return;
  }

  if (isCourse && !course && !courseCode) {
    formError.value = '选择「课程」分类时请填写课程编号或关联课程名称。';
    return;
  }

  if (courseCode && !/^[A-Za-z0-9][A-Za-z0-9_-]{2,23}$/.test(courseCode)) {
    formError.value = '课程编号格式无效（需 3-24 位字母、数字、下划线或连字符）。';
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
        title,
        category: form.category,
        type: form.type,
        due,
        courseCode,
        course,
        teacher: isCourse ? form.teacher.trim() : '',
        className: isCourse ? form.className.trim() : '',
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
      <div v-if="!hasPresetCourse" class="ddl-filter-group">
        <label for="ddl-category">分类</label>
        <select id="ddl-category" v-model="selectedCategory" class="ddl-select">
          <option value="all">全部分类</option>
          <option v-for="cat in categoryOptions" :key="cat" :value="cat">{{ cat }}</option>
        </select>
      </div>

      <div
        v-if="!hasPresetCourse && (selectedCategory === 'all' || selectedCategory === '课程') && courseOptions.length > 0"
        class="ddl-filter-group"
      >
        <label for="ddl-course">课程</label>
        <select id="ddl-course" v-model="selectedCourse" class="ddl-select">
          <option value="all">全部课程</option>
          <option v-for="c in courseOptions" :key="c" :value="c">{{ c }}</option>
        </select>
      </div>

      <div
        v-if="classOptions.length > 0 && (selectedCategory === 'all' || selectedCategory === '课程')"
        class="ddl-filter-group"
      >
        <label for="ddl-class">教师 / 教学班</label>
        <select id="ddl-class" v-model="selectedClass" class="ddl-select">
          <option value="all">全部教师/教学班</option>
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
          <input v-model="hideExpired" type="checkbox" :disabled="Boolean(selectedDate)" />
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
          <label for="f-title">事项名称 *</label>
          <input id="f-title" v-model="form.title" type="text" maxlength="80" placeholder="例如：体测预约 / 期中大作业" required />
        </div>

        <div class="ddl-field">
          <label for="f-category">分类</label>
          <select id="f-category" v-model="form.category">
            <option v-for="cat in categoryOptions" :key="cat" :value="cat">{{ cat }}</option>
          </select>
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

        <template v-if="form.category === '课程'">
          <div class="ddl-field">
            <label for="f-course-code">课程编号（推荐填写）</label>
            <input
              id="f-course-code"
              v-model="form.courseCode"
              type="text"
              maxlength="24"
              list="ddl-course-code-suggestions"
              placeholder="例如：04830050"
            />
            <datalist id="ddl-course-code-suggestions">
              <option
                v-for="c in knownCourses.filter((x) => x.courseCode)"
                :key="c.courseCode"
                :value="c.courseCode"
              >
                {{ c.course }}
              </option>
            </datalist>
          </div>

          <div class="ddl-field">
            <label for="f-course">关联课程 *</label>
            <input
              id="f-course"
              v-model="form.course"
              type="text"
              maxlength="60"
              list="ddl-course-suggestions"
              placeholder="例如：数据结构与算法"
              required
            />
            <datalist id="ddl-course-suggestions">
              <option v-for="c in knownCourses" :key="`${c.courseCode}-${c.course}`" :value="c.course" />
            </datalist>
          </div>

          <div class="ddl-field">
            <label for="f-teacher">任课教师（选填）</label>
            <input id="f-teacher" v-model="form.teacher" type="text" maxlength="30" placeholder="例如：张老师" />
          </div>

          <div class="ddl-field">
            <label for="f-class">教学班（选填）</label>
            <input id="f-class" v-model="form.className" type="text" maxlength="30" placeholder="例如：01班" />
          </div>
        </template>

        <div class="ddl-field">
          <label for="f-location">地点 / 提交方式</label>
          <input id="f-location" v-model="form.location" type="text" maxlength="80" placeholder="例如：教学网 / 校内问卷" />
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

    <div class="ddl-layout">
      <div class="ddl-main">
        <div v-if="!compact || selectedDate" class="ddl-summary-bar">
          <span v-if="!compact">共显示 {{ filteredItems.length }} 项（总计 {{ allItems.length }} 项）</span>
          <span v-else>已按日历筛选</span>
          <div class="ddl-summary-actions">
            <button
              v-if="selectedDate"
              type="button"
              class="ddl-date-chip"
              @click="selectedDate = ''"
            >
              📅 {{ selectedDate }} ×
            </button>
            <template v-if="!compact && apiBaseUrl">
              <button
                v-if="!adminPasscode"
                type="button"
                class="admin-trigger"
                @click="showAdminPrompt = !showAdminPrompt; adminError = ''"
              >
                管理
              </button>
              <span v-else class="admin-status">
                管理模式
                <button type="button" class="admin-exit-btn" @click="exitAdmin">退出</button>
              </span>
            </template>
          </div>
        </div>

        <form v-if="!compact && showAdminPrompt && !adminPasscode" class="admin-bar" @submit.prevent="enableAdmin">
          <input
            v-model="adminInput"
            type="password"
            class="admin-input"
            placeholder="输入管理员口令以启用删除"
            required
          />
          <button type="submit" class="admin-confirm-btn">开启</button>
          <button type="button" class="admin-cancel-btn" @click="showAdminPrompt = false">取消</button>
        </form>

        <div v-if="adminError" class="ddl-feedback error">
          {{ adminError }}
        </div>

        <div v-if="filteredItems.length > 0" class="ddl-list">
          <div
            v-for="(item, idx) in filteredItems"
            :key="item.id || `${item.category}-${item.courseCode}-${item.course}-${item.title}-${item.due}-${idx}`"
            class="ddl-card"
            :class="[`level-${getCountdownInfo(item).level}`, { 'is-expired': getCountdownInfo(item).expired }]"
          >
            <div class="ddl-card-top">
              <div class="ddl-card-title-wrap">
                <a
                  v-if="resolveCourseLink(item)"
                  class="ddl-title"
                  :href="withBase(resolveCourseLink(item))"
                >
                  {{ item.title }}
                </a>
                <span v-else class="ddl-title ddl-title-static">{{ item.title }}</span>
              </div>

              <div class="ddl-card-right">
                <span class="ddl-badge" :class="getCountdownInfo(item).level">
                  {{ getCountdownInfo(item).text }}
                </span>
                <span class="ddl-due-text">{{ item.due }}</span>
                <button
                  v-if="!compact && adminPasscode && item.id"
                  type="button"
                  class="admin-delete-btn"
                  :disabled="deletingId === item.id"
                  @click="deleteDdl(item)"
                >
                  {{ deletingId === item.id ? '删除中' : '删除' }}
                </button>
              </div>
            </div>

            <div class="ddl-card-bottom">
              <span class="ddl-course-tag">{{ badgeLabel(item) }}</span>
              <span class="ddl-type-tag">{{ item.type }}</span>
              <span v-if="item.location" class="ddl-meta-chip">📍 {{ item.location }}</span>
              <span v-if="item.note" class="ddl-meta-chip">📝 {{ item.note }}</span>
              <a
                v-if="resolveCourseLink(item)"
                class="ddl-course-link"
                :href="withBase(resolveCourseLink(item))"
              >
                课程资料 →
              </a>
            </div>
          </div>
        </div>

        <div v-else class="ddl-empty">
          <p v-if="selectedDate">
            {{ selectedDate }} 暂无 DDL。
            <button type="button" class="ddl-empty-reset" @click="selectedDate = ''">查看全部</button>
          </p>
          <p v-else>当前暂无 DDL。</p>
        </div>
      </div>

      <div class="ddl-calendar-col">
        <DdlCalendar
          :items="attributeFilteredItems"
          :selected-date="selectedDate"
          :now-ms="nowMs"
          @select-date="onSelectDate"
        />
      </div>
    </div>
  </div>
</template>
