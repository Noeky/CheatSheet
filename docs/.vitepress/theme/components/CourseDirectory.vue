<script setup lang="ts">
import { courseMajors, majorLabel, majors } from '../../../../data/majors.mjs';
import MajorFilter from './MajorFilter.vue';
import { memberRequest, isAdmin } from '../classSession';
import { nextTick, computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import ddlData from '../../data/ddls.json';
import { compareCourseCodes, courseDetailLink, mergeDeadlines, matchesCourse } from '../ddlCourses.mjs';
import Icon from './Icon.vue';
import { withBase } from 'vitepress';
import courseIndexData from '../../data/course-index.json';
import ddlApiConfig from '../class-api.json';

interface CourseIndexEntry {
  courseCode: string;
  course: string;
  semester?: string;
  department?: string;
  className?: string;
  teacher?: string;
  link: string;
  repoPath?: string;
  materialCount: number;
}

interface LiveCourseEntry {
  courseCode: string;
  course: string;
  department?: string;
  note?: string;
  majors?: string[];
}

interface CourseCard {
  key: string;
  courseCode: string;
  course: string;
  department: string;
  link: string;
  repoDir: string;
  isLive: boolean;
  materials: number;
  majors: string[];
  classes: { label: string; link: string }[];
}

const apiBaseUrl = String(ddlApiConfig?.apiBaseUrl || '')
  .trim()
  .replace(/\/+$/, '');

const staticEntries = (courseIndexData?.items ?? []) as CourseIndexEntry[];
const liveCourses = ref<LiveCourseEntry[]>([]);

const unavailable = ref(false);
const keyword = ref('');
const selectedMajor = ref('');
const showForm = ref(false);
const submitting = ref(false);
const formError = ref('');
const formSuccess = ref('');

const form = reactive({
  courseCode: '',
  course: '',
  department: '',
  majors: [] as string[]
});

const adminError = ref('');
const editing = ref('');
const formElement = ref<HTMLFormElement>();
const deletingCode = ref('');

const deadlines = ref(mergeDeadlines(ddlData.items));
const ddlStatus = ref(apiBaseUrl ? 'loading' : 'ready');
const now = ref(0);
let timer: number;
onUnmounted(() => clearInterval(timer));

onMounted(async () => {
  now.value = Date.now();
  timer = window.setInterval(() => { now.value = Date.now(); }, 30000);
  if (!apiBaseUrl) return;
  try {
    const res = await fetch(apiBaseUrl + '/api/ddls', { signal: AbortSignal.timeout(9000) });
    if (!res.ok) throw new Error();
    const { items } = await res.json();
    if (!Array.isArray(items)) throw new Error();
    deadlines.value = mergeDeadlines([...ddlData.items, ...items]);
    ddlStatus.value = 'ready';
  } catch {
    ddlStatus.value = 'failed';
  }
});

const counts = computed(() => {
  const pending = deadlines.value.filter(item => item.timestamp >= now.value);
  return new Map(courses.value.map(card => [card.key, pending.filter(item =>
    matchesCourse(item, { code: card.courseCode, name: card.course })
  ).length]));
});

onMounted(async () => {
  keyword.value = new URLSearchParams(location.search).get('course_code') || '';
  if (!apiBaseUrl) return;
  try {
    const res = await fetch(`${apiBaseUrl}/api/courses`, { signal: AbortSignal.timeout(9000) });
    if (!res.ok) throw new Error();
    const data = await res.json();
    if (Array.isArray(data?.items)) {
      liveCourses.value = [...data.items, ...liveCourses.value];
    }
  } catch {
    unavailable.value = true;
  }
});

const courses = computed<CourseCard[]>(() => {
  const map = new Map<string, CourseCard>();

  for (const entry of staticEntries) {
    const code = String(entry.courseCode || '').trim().toUpperCase();
    const key = code || `NAME:${entry.course}`;
    let card = map.get(key);
    if (!card) {
      card = {
        key,
        courseCode: code,
        course: entry.course || code,
        department: entry.department || '',
        link: '',
        repoDir: '',
        isLive: false,
        majors: courseMajors(entry),
        materials: 0,
        classes: []
      };
      map.set(key, card);
    }

    card.materials += entry.materialCount || 0;
    if (!card.repoDir && entry.repoPath) {
      card.repoDir = entry.repoPath.replace(/\/(classes\/[^/]+|index\.md)$/, '');
    }

    if (!entry.className && !entry.teacher) {
      card.link = entry.link;
    } else {
      const label = [entry.teacher, entry.className].filter(Boolean).join(' · ');
      if (label && !card.classes.some((c) => c.link === entry.link)) {
        card.classes.push({ label, link: entry.link });
      }
      if (!card.link) card.link = entry.link;
    }
  }

  for (const live of liveCourses.value) {
    const code = String(live.courseCode || '').trim().toUpperCase();
    if (!code) continue;
    const existing = map.get(code);
    if (existing) {
      existing.isLive = true;
      existing.majors = courseMajors(live);
      existing.course = live.course || existing.course;
      if (!existing.department && live.department) {
        existing.department = live.department;
      }
      continue;
    }
    map.set(code, {
      key: code,
      courseCode: code,
      course: live.course || code,
      department: live.department || '',
      link: courseDetailLink(code),
      majors: courseMajors(live),
      materials: 0,
      repoDir: '',
      isLive: true,
      classes: []
    });
  }

  return Array.from(map.values()).sort(
    (a, b) =>
      compareCourseCodes(a.courseCode, b.courseCode) ||
      a.course.localeCompare(b.course, 'zh-CN')
  );
});

const filteredCourses = computed(() => {
  const q = keyword.value.trim().toLowerCase();
  return courses.value.filter(
    (c) => (!selectedMajor.value || c.majors.includes(selectedMajor.value)) && (
      !q || c.majors.some(major => major.includes(q)) ||
      c.courseCode.toLowerCase().includes(q) ||
      c.course.toLowerCase().includes(q) ||
      c.department.toLowerCase().includes(q) ||
      c.classes.some(cls => cls.label.toLowerCase().includes(q)))
  );
});

async function deleteCourse(card: CourseCard) {
  if (!card.courseCode || !apiBaseUrl || !isAdmin.value) return;
  if (typeof window !== 'undefined' && !window.confirm(`仅移除在线登记，已发布的资料与 DDL 会保留。确定移除「${card.course}（${card.courseCode}）」吗？`)) {
    return;
  }

  deletingCode.value = card.courseCode;
  adminError.value = '';
  try {
    const res = await memberRequest('/api/courses/' + encodeURIComponent(card.courseCode), undefined, 'DELETE');
    if (!res) return;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      adminError.value = data?.error || `删除失败（${res.status}）`;
      return;
    }
    if (editing.value === card.courseCode) cancelEdit();
    liveCourses.value = liveCourses.value.filter(
      (c) => String(c.courseCode || '').toUpperCase() !== card.courseCode
    );
  } catch {
    adminError.value = '删除请求失败，请稍后重试。';
  } finally {
    deletingCode.value = '';
  }
}

function closeMenu(event: FocusEvent) {
  const menu = event.currentTarget as HTMLDetailsElement;
  if (!menu.contains(event.relatedTarget as Node | null)) menu.open = false;
}

const defaults = { ...form };
function cancelEdit() {
  editing.value = '';
  Object.assign(form, defaults);
  formError.value = '';
  showForm.value = false;
}
watch(isAdmin, ok => { if (!ok && editing.value) cancelEdit(); });

function editItem(card: CourseCard) {
  const row = liveCourses.value.find(item => item.courseCode === card.courseCode);
  if (!row || !isAdmin.value) return;
  editing.value = row.courseCode;
  Object.assign(form, { courseCode: row.courseCode, course: row.course, department: row.department || '', majors: [...card.majors] });
  formError.value = formSuccess.value = '';
  showForm.value = true;
  nextTick(() => formElement.value?.scrollIntoView({ block: 'center' }));
}

function toggleForm() {
  if (editing.value) return cancelEdit();
  showForm.value = !showForm.value;
  if (showForm.value && selectedMajor.value && !form.courseCode && !form.course && !form.majors.length) {
    form.majors = [selectedMajor.value];
  }
  formError.value = '';
  formSuccess.value = '';
}

async function handleSubmit() {
  formError.value = '';
  formSuccess.value = '';

  if (!apiBaseUrl) {
    formError.value = '在线添加接口尚未启用，请联系维护同学配置接口地址。';
    return;
  }

  const courseCode = form.courseCode.trim().toUpperCase();
  const course = form.course.trim();

  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{2,23}$/.test(courseCode)) {
    formError.value = '请填写有效课程编号（3-24 位字母、数字、下划线或连字符，例如 04830050）。';
    return;
  }
  if (!course) {
    formError.value = '请填写课程名称。';
    return;
  }

  submitting.value = true;
  try {
    const res = await memberRequest('/api/courses' + (editing.value ? '/' + encodeURIComponent(editing.value) : ''), {
      courseCode,
      course,
      department: form.department.trim(),
      majors: form.majors
    }, editing.value ? 'PUT' : 'POST');
    if (!res) return;

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      formError.value = data?.error || `保存失败（${res.status}）`;
      return;
    }

    if (data?.item) {
      liveCourses.value = [...liveCourses.value.filter(row => row.courseCode !== courseCode), data.item];
    }

    keyword.value = '';
    form.courseCode = '';
    form.course = '';
    form.department = '';
    if (selectedMajor.value && !form.majors.includes(selectedMajor.value)) selectedMajor.value = '';
    form.majors = [];
    formSuccess.value = (editing.value ? '已修改课程 ' : '已添加课程 ') + `${courseCode} · ${course}`;
    if (editing.value) cancelEdit();
    showForm.value = false;
  } catch {
    formError.value = '网络请求失败，请稍后重试。';
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="course-directory">
    <MajorFilter v-model="selectedMajor" />
    <div class="course-toolbar">
      <label class="search-wrap"><Icon name="search" />
      <input
        v-model="keyword"
        type="search"
        class="course-search"
        aria-label="搜索课程" placeholder="课程、编号、院系或教师"
      /></label>

      <button type="button" class="ddl-add-btn" :disabled="submitting" @click="toggleForm">
        {{ showForm ? '收起' : '+ 添加课程' }}
      </button>
    </div>

    <div v-if="unavailable" role="status" class="ddl-feedback error">在线课程暂时无法加载，以下仅显示已发布的课程。</div>
    <div v-if="formSuccess" class="ddl-feedback success">
      {{ formSuccess }}
    </div>

    <form v-if="showForm" ref="formElement" class="ddl-form" @submit.prevent="handleSubmit">
      <div class="ddl-form-grid">
        <div class="ddl-field">
          <label for="c-code">课程编号 *</label>
          <input
            id="c-code" :disabled="!!editing"
            v-model="form.courseCode"
            type="text"
            maxlength="24"
            placeholder="例如：04830050"
            required
          />
        </div>

        <div class="ddl-field">
          <label for="c-name">课程名称 *</label>
          <input
            id="c-name"
            v-model="form.course"
            type="text"
            maxlength="60"
            placeholder="例如：数据结构与算法"
            required
          />
        </div>

        <div class="ddl-field">
          <label for="c-dept">开课院系（选填）</label>
          <input
            id="c-dept"
            v-model="form.department"
            type="text"
            maxlength="40"
            placeholder="例如：工学院 / 信息科学技术学院"
          />
        </div>
        <fieldset class="major-options">
          <legend>适用专业（可多选）</legend>
          <label v-for="major in majors" :key="major">
            <input v-model="form.majors" type="checkbox" :value="major" />{{ major }}
          </label>
        </fieldset>
      </div>

      <div v-if="formError" class="ddl-feedback error">
        {{ formError }}
      </div>

      <div class="ddl-form-actions">
        <button v-if="editing" type="button" @click="cancelEdit" :disabled="submitting">取消修改</button>
        <button type="submit" class="ddl-submit-btn" :disabled="submitting">
          {{ submitting ? '保存中...' : editing ? '保存修改' : '确认添加' }}
        </button>
      </div>
    </form>

    <div class="ddl-summary-bar">
      <span>共 {{ filteredCourses.length }} 门课程</span>
    </div>

    <div v-if="adminError" class="ddl-feedback error">
      {{ adminError }}
    </div>

    <div v-if="filteredCourses.length > 0" class="course-grid">
      <article v-for="card in filteredCourses" :key="card.key" class="course-card">
        <span class="symbol"><Icon name="book"/></span>
        <div class="course-copy">
          <a :href="withBase(card.link)" class="course-name">{{ card.course }}</a>
          <div class="course-info">{{ [card.courseCode, majorLabel(card) || card.department].filter(Boolean).join('　·　') }}</div>
          <div v-if="card.classes.length" class="class-links">
            <a v-for="cls in card.classes" :key="cls.link" :href="withBase(cls.link)">{{ cls.label }} ›</a>
          </div>
        </div>
        <div class="course-stats">
          <span :class="{ populated: card.materials }">{{ card.materials }} 份资料</span>
          <span v-if="ddlStatus === 'ready'" :class="{ pending: counts.get(card.key) }">{{ counts.get(card.key) }} 项待办 DDL</span>
          <span v-else>{{ ddlStatus === 'loading' ? 'DDL 加载中' : 'DDL 暂不可用' }}</span>
        </div>
        <Icon name="arrow" v-if="!isAdmin"/>
        <div v-else class="course-actions">
          <details @keydown.esc="($event.currentTarget as HTMLDetailsElement).open = false" @focusout="closeMenu">
            <summary :aria-label="card.course + '的更多操作'">•••</summary>
            <div class="menu" @click="($event.currentTarget as HTMLElement).closest('details')?.removeAttribute('open')">
              <a v-if="isAdmin && card.repoDir" :href="'https://github.com/Noeky/CheatSheet/tree/main/'+card.repoDir" target="_blank" rel="noopener">管理资料 ↗</a>
              <button v-if="card.isLive" :disabled="submitting" @click="editItem(card)">编辑课程</button>
              <button v-if="isAdmin && card.isLive" class="admin-delete-btn" :disabled="!!deletingCode" @click="deleteCourse(card)">移除在线登记</button>
            </div>
          </details>
        </div>
      </article>
    </div>

    <div v-else class="ddl-empty">
      <p v-if="keyword">没有匹配的课程。<button class="ddl-empty-reset" @click="keyword = ''">清除搜索</button></p>
      <p v-else>暂无课程，可在上方添加。</p>
    </div>
  </div>
</template>

<style scoped>
.major-options { display: flex; align-items: center; gap: 6px 14px; flex-wrap: wrap; min-width: 0; font-size: 14px; }
.major-options legend { margin-bottom: 6px; }
.major-options label { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
.major-options input { accent-color: var(--vp-c-brand-1); }
@media (max-width: 640px) { .major-options { grid-column: 1 / -1; } }
</style>
