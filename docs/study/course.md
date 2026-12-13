---
title: 课程详情
pageClass: course-page
search: false
---

<script setup>
import { onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import index from '../.vitepress/data/course-index.json'
import config from '../.vitepress/theme/class-api.json'

const course = ref(null)
const status = ref('正在加载课程…')
onMounted(async () => {
  const code = new URLSearchParams(location.search).get('course_code')?.trim().toUpperCase()
  // Old bookmarks follow the course once its first submission is published.
  const published = index.items.find(item => item.courseCode === code)
  if (published) return location.replace(withBase(published.link))
  try {
    const response = await fetch(config.apiBaseUrl + '/api/courses', { signal: AbortSignal.timeout(9000) })
    if (!response.ok) throw new Error()
    const { items } = await response.json()
    course.value = items.find(item => item.courseCode === code)
    if (!course.value) status.value = '未找到这门课程。'
  } catch {
    status.value = '课程加载失败，请刷新重试。'
  }
})
</script>

<div v-if="course">
  <CourseHeader :online="course" />
  <h2>学习资料与分享</h2>
</div>
<div v-else role="status">
  <a :href="withBase('/study/')">← 全部课程</a>
  <p>{{ status }}</p>
</div>
