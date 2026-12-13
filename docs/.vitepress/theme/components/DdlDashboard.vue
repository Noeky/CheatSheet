<script setup lang="ts">
import CourseFields from './CourseFields.vue';
import { ddlCourses, matchesCourse } from '../ddlCourses.mjs';
import { useAdmin } from '../useAdmin';
import Icon from './Icon.vue';
import { computed, onUnmounted, onMounted, reactive, ref, watch } from 'vue';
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

const props = withDefaults(
  defineProps<{
    compact?: boolean;
    teacherFilter?: string;
    classFilter?: string;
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
const onlineCourses = ref<Pick<CourseIndexEntry, 'courseCode' | 'course'>[]>([]);
const coursesUnavailable = ref(false);
const nowMs = ref<number>(
  ddlData?.generatedAt ? new Date(ddlData.generatedAt).getTime() : 0
);

const categoryOptions = ['课程', '班级事务', '学业/教务', '活动报名', '其他'];
const typeOptions = ['大作业', '考试', '平时作业', '实验', '报名', '填报', '事务', '其他'];

const hasPresetCourse = computed(() => Boolean(props.courseFilter || props.courseCodeFilter));

const selectedDate = ref<string>('');
const showForm = ref(false);
const submitting = ref(false);
const formError = ref('');
const formSuccess = ref('');

const { adminPasscode, showAdminPrompt, adminInput, adminError, enableAdmin, exitAdmin } = useAdmin();
const deletingId = ref('');

const form = reactive({
  title: '',
  category: '课程',
  type: '平时作业',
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

const unavailable = ref(false);
const loading = ref(Boolean(apiBaseUrl));
const addLink = computed(() => {
  const params = new URLSearchParams({ add: '1' });
  if (props.courseFilter) params.set('course', props.courseFilter);
  if (props.courseCodeFilter) params.set('course_code', props.courseCodeFilter);
  if (props.teacherFilter) params.set('teacher', props.teacherFilter);
  if (props.classFilter) params.set('class_name', props.classFilter);
  return withBase('/ddl?' + params);
});

let timer: number;
onUnmounted(() => clearInterval(timer));
onMounted(async () => {
  timer = window.setInterval(() => { nowMs.value = Date.now(); }, 30000);
  nowMs.value = Date.now();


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
      form.teacher = params.get('teacher') || '';
      form.className = params.get('class_name') || '';
      if (qCode) form.courseCode = qCode;
      if (qCourse) form.course = qCourse;
    }
  }

  if (!apiBaseUrl) return;

  async function loadItems(path: string) {
    const res = await fetch(apiBaseUrl + path, { signal: AbortSignal.timeout(9000) });
    if (!res.ok) throw new Error();
    const data = await res.json();
    if (!Array.isArray(data.items)) throw new Error();
    return data.items;
  }
  if (!props.compact && !hasPresetCourse.value) {
    loadItems('/api/courses')
      .then(items => { onlineCourses.value = items; })
      .catch(() => { coursesUnavailable.value = true; });
  }
  try {
    liveItems.value = [...await loadItems('/api/ddls'), ...liveItems.value];
  } catch {
    unavailable.value = true;
  } finally {
    loading.value = false;
  }
});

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
  if (!code && c) {
    candidates = courseIndex.filter((entry) => entry.course === c);
  }
  if (candidates.length === 0) return '';

  const cls = (item.className || '').trim();
  const t = (item.teacher || '').trim();

  const exact = candidates.find(
    (entry) => (entry.className || '') === cls && (entry.teacher || '') === t
  );
  if (exact) return exact.link;

  if (t && !cls) {
    const byTeacher = candidates.find((entry) => entry.teacher === t);
    if (byTeacher) return byTeacher.link;
  }

  if (cls && !t) {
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
        course: item.course || (courseCode && (courseIndex.find(entry => entry.courseCode === courseCode)
          || onlineCourses.value.find(entry => entry.courseCode === courseCode))?.course),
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
const selectedCourse = ref('all');
const selectedClass = ref<string>('all');
const selectedType = ref<string>('all');
const hideExpired = ref<boolean>(true);

watch(
  () => [props.courseFilter, props.courseCodeFilter],
  ([nameVal, codeVal]) => {
    selectedCourse.value = 'all';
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

const courseOptions = computed(() => ddlCourses([...courseIndex, ...onlineCourses.value, ...allItems.value]));
const activeCourse = computed(() => courseOptions.value.find(c => c.key === selectedCourse.value));
const courseHasNoDeadlines = computed(() => activeCourse.value && !unavailable.value &&
  !allItems.value.some(item => matchesCourse(item, activeCourse.value)));

function classLabel(item: DdlItem): string {
  return [item.teacher, item.className].filter(Boolean).join(' · ');
}

const classOptions = computed(() => {
  const set = new Set<string>();
  for (const item of allItems.value) {
    if (!item.course && !item.courseCode) continue;
    if (hasPresetCourse.value ? !matchesPresetCourse(item) : !matchesCourse(item, activeCourse.value)) continue;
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
  if (props.teacherFilter && item.teacher && props.teacherFilter !== item.teacher) return false;
  if (props.classFilter && item.className && item.className !== '公共/统一要求' && props.classFilter !== item.className) return false;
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
    if (!hasPresetCourse.value && !matchesCourse(item, activeCourse.value)) return false;
    if (selectedClass.value !== 'all' && classLabel(item) !== selectedClass.value) return false;
    if (selectedType.value !== 'all' && item.type !== selectedType.value) return false;
    return true;
  })
);

const filteredItems = computed(() => {
  const list = attributeFilteredItems.value.filter((item) => {
    if (hideExpired.value && item.timestamp < nowMs.value) return false;
    return !selectedDate.value || itemDueDate(item) === selectedDate.value;
  });

  return props.compact && !hasPresetCourse.value && !selectedDate.value ? list.slice(0, 6) : list;
});

function onSelectDate(dateStr: string) {
  selectedDate.value = dateStr;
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
  const course = activeCourse.value;
  if (showForm.value && course && !form.title && !form.note && !form.dueDate) {
    form.category = '课程';
    if (form.courseCode !== course.code || form.course !== course.name) {
      form.teacher = form.className = '';
    }
    form.courseCode = course.code;
    form.course = course.name;
  }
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
    selectedDate.value = '';
    selectedCategory.value = selectedCourse.value = selectedClass.value = selectedType.value = 'all';
    if (data.item?.timestamp < Date.now()) hideExpired.value = false;
    formSuccess.value = '已添加「' + title + '」';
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
          <option v-for="c in courseOptions" :key="c.key" :value="c.key">{{ c.label }}</option>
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
          <input v-model="hideExpired" type="checkbox" />
          <span>隐藏已过期</span>
        </label>

        <button type="button" class="ddl-add-btn" @click="toggleForm">
          {{ showForm ? '收起' : '+ 添加 DDL' }}
        </button>
      </div>
    </div>

    <div v-if="coursesUnavailable" class="ddl-feedback error" role="status">在线课程目录暂时不可用，仍可筛选已有日程或手动填写课程。</div>
    <div v-if="formSuccess" class="ddl-feedback success">
      {{ formSuccess }}
    </div>

    <form v-if="!compact && showForm" class="ddl-form" @submit.prevent="handleSubmit">
      <div class="ddl-privacy">
        <strong>提交后，任何访客都能看到这条提醒。</strong>
        请勿在标题、地点或备注中填写姓名、学号、联系方式、口令、提取码等敏感信息。
      </div>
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

        <CourseFields v-if="form.category === '课程'" :items="allItems" :directory="hasPresetCourse ? undefined : onlineCourses"
          v-model:course="form.course" v-model:code="form.courseCode"
          v-model:teacher="form.teacher" v-model:group="form.className" />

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
          <input id="f-passcode" v-model="form.passcode" type="password" autocomplete="current-password" placeholder="输入班级口令" required />
        </div>
      </div>

      <div v-if="formError" class="ddl-feedback error">
        {{ formError }}
      </div>

      <div class="ddl-form-actions">
        <button type="submit" class="ddl-submit-btn" :disabled="submitting">
          {{ submitting ? '提交中...' : '发布到共享看板' }}
        </button>
      </div>
    </form>

    <div v-if="hasPresetCourse" class="course-deadlines">
      <strong>近期 DDL</strong>
      <span v-if="!filteredItems.length">{{ loading ? '正在加载…' : unavailable ? '在线数据暂不可用' : '暂无待办' }}</span>
      <a :href="addLink">＋ 添加 DDL</a>
    </div>
    <div v-if="unavailable && (!hasPresetCourse || filteredItems.length)" class="ddl-feedback error" role="status">未能加载在线 DDL，仅显示已发布的静态数据。</div>
    <div class="ddl-layout" :class="{ inline: hasPresetCourse }">
      <div class="ddl-main">
        <div v-if="!compact || selectedDate" class="ddl-summary-bar">
          <span v-if="!compact">{{ filteredItems.length }} 项日程</span>
          <span v-else>已按日历筛选</span>
          <div class="ddl-summary-actions">
            <button
              v-if="selectedDate"
              type="button"
              class="ddl-date-chip"
              @click="selectedDate = ''"
            >
              {{ selectedDate }} ×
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
            type="password" autocomplete="current-password"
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
            <time :datetime="item.dueIso" :title="item.due">
              <strong>{{ item.due.slice(5,10).replace('-', '/') }}</strong>
              {{ item.due.slice(11,16) || '23:59' }}
            </time>
            <div class="ddl-copy">
              <a v-if="resolveCourseLink(item) && !hasPresetCourse" class="ddl-title" :href="withBase(resolveCourseLink(item))">{{ item.title }}</a>
              <strong v-else class="ddl-title">{{ item.title }}</strong>
              <div>{{ [badgeLabel(item), item.type, item.location].filter(Boolean).join(' · ') }}</div>
              <div v-if="item.note">{{ item.note }}</div>
            </div>
            <div class="ddl-status">
              <span class="ddl-badge">{{ getCountdownInfo(item).text }}</span>
              <button v-if="!compact && adminPasscode && item.id" class="admin-delete-btn" :disabled="!!deletingId" @click="deleteDdl(item)">删除</button>
            </div>
          </div>
        </div>
        <div v-else-if="!hasPresetCourse" class="ddl-empty">
          <span class="symbol"><Icon name="check"/></span>
          <strong v-if="loading">正在加载日程…</strong>
          <strong v-else-if="selectedDate">{{ selectedDate }} 没有符合条件的日程</strong>
          <strong v-else-if="courseHasNoDeadlines">{{ activeCourse?.label }} 暂未登记 DDL</strong>
          <strong v-else>{{ unavailable ? '暂无静态日程' : allItems.length ? '没有符合条件的日程' : '暂无待办事项' }}</strong>
          <button v-if="selectedDate" class="ddl-empty-reset" @click="selectedDate = ''">清除日期筛选</button>
          <a v-else-if="compact" :href="addLink">＋ 添加 DDL</a>
        </div>
      </div>

      <div v-if="!hasPresetCourse" class="ddl-calendar-col">
        <DdlCalendar
          :items="attributeFilteredItems.filter(i => !hideExpired || i.timestamp >= nowMs)"
          :selected-date="selectedDate"
          :now-ms="nowMs"
          @select-date="onSelectDate"
        />
      </div>
    </div>
  </div>
</template>
