<script setup lang="ts">
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import index from '../../data/course-index.json'
import Icon from './Icon.vue'

const props = defineProps<{ online?: {courseCode: string; course: string; department?: string} }>()
const { frontmatter, page } = useData()
const meta = computed<Record<string, any>>(() => props.online || frontmatter.value)
const semester = computed(() => String(meta.value.semester || '')
  .replace(/-fall$/, ' 年秋季').replace(/-spring$/, ' 年春季').replace(/-summer$/, ' 年暑期'))
const entries = computed(() => {
  if (props.online) return []
  const dir = page.value.relativePath.replace(/(classes\/[^/]+|index\.md)$/, '')
  return index.items.filter(item => item.repoPath.startsWith('docs/'+dir))
})
const upload = computed(() => {
  const { course, courseCode, teacher, className } = meta.value
  const params = new URLSearchParams({ course, course_code: courseCode })
  if (teacher) params.set('teacher', teacher)
  if (className) params.set('class_name', className)
  return withBase('/upload?' + params)
})
</script>

<template>
  <header class="course-head" id="course-top">
    <a :href="withBase('/study/')" class="back">← 全部课程</a>
    <div class="section-title">
      <h1>{{ meta.course }}</h1>
      <a class="solid" :href="upload"><Icon name="upload"/>上传资料</a>
    </div>
    <div class="course-info">{{ [meta.courseCode, meta.department, semester, meta.schedule].filter(Boolean).join('　·　') }}</div>
    <nav v-if="entries.length" class="course-tabs" aria-label="切换教学班">
      <a v-for="item in entries" :key="item.link" :href="withBase(item.link)"
        :aria-current="item.repoPath === 'docs/'+page.relativePath ? 'page' : undefined">
        {{ [item.teacher, item.className].filter(Boolean).join(' · ') || '公共资料' }}
      </a>
    </nav>
  </header>
  <DdlDashboard compact :course-code-filter="String(meta.courseCode || '')" :course-filter="meta.course"
    :teacher-filter="meta.teacher" :class-filter="meta.className" />
</template>
