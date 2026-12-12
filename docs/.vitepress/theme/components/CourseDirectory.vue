<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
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
  classes: { label: string; link: string }[];
}

const apiBaseUrl = String(ddlApiConfig?.apiBaseUrl || '')
  .trim()
  .replace(/\/+$/, '');

const staticEntries = (courseIndexData?.items ?? []) as CourseIndexEntry[];
const liveCourses = ref<LiveCourseEntry[]>([]);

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

onMounted(async () => {
  if (!apiBaseUrl) return;
  try {
    const res = await fetch(`${apiBaseUrl}/api/courses`);
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data?.items)) {
      liveCourses.value = data.items;
    }
  } catch {
    // Keep static courses if API is unavailable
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
        classes: []
      };
      map.set(key, card);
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
      link: '',
      classes: []
    });
  }

  return Array.from(map.values()).sort(
    (a, b) =>
      a.course.localeCompare(b.course, 'zh-CN') ||
      a.courseCode.localeCompare(b.courseCode, 'en')
  );
});

const filteredCourses = computed(() => {
  const q = keyword.value.trim().toLowerCase();
  if (!q) return courses.value;
  return courses.value.filter(
    (c) =>
      c.courseCode.toLowerCase().includes(q) ||
      c.course.toLowerCase().includes(q) ||
      c.department.toLowerCase().includes(q)
  );
});

function buildUploadUrl(card: CourseCard): string {
  const params = new URLSearchParams({
    template: 'submit-material.yml',
    course: card.course
  });
  if (card.courseCode) {
    params.set('course_code', card.courseCode);
  }
  return `https://github.com/Noeky/CheatSheet/issues/new?${params.toString()}`;
}

function buildAddDdlUrl(card: CourseCard): string {
  const params = new URLSearchParams({
    add: '1',
    course: card.course
  });
  if (card.courseCode) {
    params.set('course_code', card.courseCode);
  }
  return withBase(`/ddl?${params.toString()}`);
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
      <input
        v-model="keyword"
        type="search"
        class="course-search"
        placeholder="按课程编号、名称或开课院系筛选..."
      />

      <button type="button" class="ddl-add-btn" @click="toggleForm">
        {{ showForm ? '收起' : '+ 添加课程' }}
      </button>
    </div>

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
            type="password"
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

    <div v-if="filteredCourses.length > 0" class="course-grid">
      <article v-for="card in filteredCourses" :key="card.key" class="course-card">
        <div class="course-card-top">
          <div class="course-card-head">
            <span v-if="card.courseCode" class="course-code-badge">{{ card.courseCode }}</span>
            <span v-if="card.department" class="course-dept-tag">{{ card.department }}</span>
          </div>

          <div class="course-card-title">
            <a v-if="card.link" :href="withBase(card.link)">{{ card.course }}</a>
            <span v-else>{{ card.course }}</span>
          </div>

          <div v-if="card.classes.length > 0" class="course-class-pills">
            <a
              v-for="cls in card.classes"
              :key="cls.link"
              class="course-class-pill"
              :href="withBase(cls.link)"
            >
              {{ cls.label }}
            </a>
          </div>
        </div>

        <div class="course-card-actions">
          <a v-if="card.link" class="course-action primary" :href="withBase(card.link)">
            查看资料 →
          </a>
          <a
            class="course-action"
            :href="buildUploadUrl(card)"
            target="_blank"
            rel="noopener noreferrer"
          >
            上传资料
          </a>
          <a class="course-action" :href="buildAddDdlUrl(card)">
            添加 DDL
          </a>
        </div>
      </article>
    </div>

    <div v-else class="ddl-empty">
      <p>暂未添加课程，点击上方「+ 添加课程」登记课程编号。</p>
    </div>
  </div>
</template>
