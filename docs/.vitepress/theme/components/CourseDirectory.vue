<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';
import { useAdmin } from '../useAdmin';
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
  classes: { label: string; link: string }[];
}

const apiBaseUrl = String(ddlApiConfig?.apiBaseUrl || '')
  .trim()
  .replace(/\/+$/, '');

const staticEntries = (courseIndexData?.items ?? []) as CourseIndexEntry[];
const liveCourses = ref<LiveCourseEntry[]>([]);

const unavailable = ref(false);
const keyword = ref('');
const showForm = ref(false);
const submitting = ref(false);
const formError = ref('');
const formSuccess = ref('');

const form = reactive({
  courseCode: '',
  course: '',
  department: '',
  passcode: ''
});

const { adminPasscode, showAdminPrompt, adminInput, adminError, enableAdmin, exitAdmin } = useAdmin();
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
  if (!q) return courses.value;
  return courses.value.filter(
    (c) =>
      c.courseCode.toLowerCase().includes(q) ||
      c.course.toLowerCase().includes(q) ||
      c.department.toLowerCase().includes(q) ||
      c.classes.some(cls => cls.label.toLowerCase().includes(q))
  );
});

async function deleteCourse(card: CourseCard) {
  if (!card.courseCode || !apiBaseUrl || !adminPasscode.value) return;
  if (typeof window !== 'undefined' && !window.confirm(`仅移除在线登记，已发布的资料与 DDL 会保留。确定移除「${card.course}（${card.courseCode}）」吗？`)) {
    return;
  }

  deletingCode.value = card.courseCode;
  adminError.value = '';
  try {
    const res = await fetch(`${apiBaseUrl}/api/courses/${encodeURIComponent(card.courseCode)}`, {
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

function toggleForm() {
  showForm.value = !showForm.value;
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
  if (!form.passcode) {
    formError.value = '请输入班级口令。';
    return;
  }

  submitting.value = true;
  try {
    const res = await fetch(`${apiBaseUrl}/api/courses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        courseCode,
        course,
        department: form.department.trim(),
        passcode: form.passcode
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      formError.value = data?.error || `添加失败（${res.status}）`;
      return;
    }

    if (data?.item) {
      liveCourses.value = [...liveCourses.value, data.item];
    }

    keyword.value = '';
    form.courseCode = '';
    form.course = '';
    form.department = '';
    form.passcode = '';
    formSuccess.value = `已添加课程 ${courseCode} · ${course}`;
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
    <div class="course-toolbar">
      <label class="search-wrap"><Icon name="search" />
      <input
        v-model="keyword"
        type="search"
        class="course-search"
        aria-label="搜索课程" placeholder="课程、编号、院系或教师"
      /></label>

      <button type="button" class="ddl-add-btn" @click="toggleForm">
        {{ showForm ? '收起' : '+ 添加课程' }}
      </button>
    </div>

    <div v-if="unavailable" role="status" class="ddl-feedback error">在线课程暂时无法加载，以下仅显示已发布的课程。</div>
    <div v-if="formSuccess" class="ddl-feedback success">
      {{ formSuccess }}
    </div>

    <form v-if="showForm" class="ddl-form" @submit.prevent="handleSubmit">
      <div class="ddl-form-grid">
        <div class="ddl-field">
          <label for="c-code">课程编号 *</label>
          <input
            id="c-code"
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

        <div class="ddl-field">
          <label for="c-passcode">班级口令 *</label>
          <input
            id="c-passcode"
            v-model="form.passcode"
            type="password" autocomplete="current-password"
            placeholder="输入班级口令"
            required
          />
        </div>
      </div>

      <div v-if="formError" class="ddl-feedback error">
        {{ formError }}
      </div>

      <div class="ddl-form-actions">
        <button type="submit" class="ddl-submit-btn" :disabled="submitting">
          {{ submitting ? '添加中...' : '确认添加' }}
        </button>
      </div>
    </form>

    <div class="ddl-summary-bar">
      <span>共 {{ filteredCourses.length }} 门课程</span>
      <div v-if="apiBaseUrl" class="ddl-summary-actions">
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
      </div>
    </div>

    <form v-if="showAdminPrompt && !adminPasscode" class="admin-bar" @submit.prevent="enableAdmin">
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

    <div v-if="filteredCourses.length > 0" class="course-grid">
      <article v-for="card in filteredCourses" :key="card.key" class="course-card">
        <span class="symbol"><Icon name="book"/></span>
        <div class="course-copy">
          <a :href="withBase(card.link)" class="course-name">{{ card.course }}</a>
          <div class="course-info">{{ [card.courseCode, card.department].filter(Boolean).join('　·　') }}</div>
          <div v-if="card.classes.length" class="class-links">
            <a v-for="cls in card.classes" :key="cls.link" :href="withBase(cls.link)">{{ cls.label }} ›</a>
          </div>
        </div>
        <div class="course-stats">
          <span :class="{ populated: card.materials }">{{ card.materials }} 份资料</span>
          <span v-if="ddlStatus === 'ready'" :class="{ pending: counts.get(card.key) }">{{ counts.get(card.key) }} 项待办 DDL</span>
          <span v-else>{{ ddlStatus === 'loading' ? 'DDL 加载中' : 'DDL 暂不可用' }}</span>
        </div>
        <Icon name="arrow" v-if="!adminPasscode"/>
        <div v-else class="course-actions">
          <details @keydown.esc="($event.currentTarget as HTMLDetailsElement).open = false" @focusout="closeMenu">
            <summary :aria-label="card.course + '的更多操作'">•••</summary>
            <div class="menu" @click="($event.currentTarget as HTMLElement).closest('details')?.removeAttribute('open')">
              <a v-if="adminPasscode && card.repoDir" :href="'https://github.com/Noeky/CheatSheet/tree/main/'+card.repoDir" target="_blank" rel="noopener">管理资料 ↗</a>
              <button v-if="adminPasscode && card.isLive" class="admin-delete-btn" :disabled="!!deletingCode" @click="deleteCourse(card)">移除在线登记</button>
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
