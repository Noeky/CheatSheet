<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { withBase } from 'vitepress'
import CourseFields from './CourseFields.vue'
import api from '../class-api.json'

const code = ref('')
const course = ref('')
const teacher = ref('')
const group = ref('')
const items = ref([])
const error = ref('')
onMounted(async () => {
  const params = new URLSearchParams(location.search)
  code.value = params.get('course_code') || ''
  course.value = params.get('course') || ''
  teacher.value = params.get('teacher') || ''
  group.value = params.get('class_name') || ''
  if (!api.apiBaseUrl) return
  try {
    const res = await fetch(api.apiBaseUrl.replace(/\/+$/, '') + '/api/ddls', { signal: AbortSignal.timeout(9000) })
    if (res.ok) items.value = (await res.json()).items
  } catch { /* Published classes remain selectable. */ }
})
function proceed() {
  if (!/^[A-Z0-9][A-Z0-9_-]{2,23}$/.test(code.value.trim()) || !course.value.trim()) {
    error.value = '请填写课程名称及有效编号（3 至 24 位字母、数字、下划线或连字符）。'
    return
  }
  const params = new URLSearchParams({
    title: '[资料投稿] ' + course.value.trim(),
    template: 'submit-material.yml', course_code: code.value.trim(), course: course.value.trim(),
    teacher: teacher.value, class_name: group.value
  })
  window.location.assign('https://github.com/Noeky/CheatSheet/issues/new?' + params)
}
</script>

<template>
  <form class="ddl-form" @submit.prevent="proceed">
    <div class="ddl-form-grid">
      <CourseFields v-model:code="code" v-model:course="course" v-model:teacher="teacher" v-model:group="group" :items="items" upload />
    </div>
    <div v-if="error" class="ddl-feedback error" role="alert">{{ error }}</div>
    <div class="ddl-form-actions">
      <small class="upload-note">投稿公开可见 · <a :href="withBase('/rights')">版权说明</a></small>
      <button class="ddl-submit-btn">下一步，上传资料 ↗</button>
    </div>
  </form>
</template>
