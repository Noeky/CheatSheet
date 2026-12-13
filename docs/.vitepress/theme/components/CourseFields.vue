<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import courseIndex from '../../data/course-index.json'
import staticDdls from '../../data/ddls.json'
import api from '../class-api.json'
import { compareCourseCodes } from '../ddlCourses.mjs'

interface Entry {
  courseCode?: string
  course?: string
  teacher?: string
  className?: string
}
const props = defineProps<{ items: Entry[], upload?: boolean, directory?: Entry[] }>()
const code = defineModel<string>('code', { required: true })
const course = defineModel<string>('course', { required: true })
const teacher = defineModel<string>('teacher', { required: true })
const group = defineModel<string>('group', { required: true })
const online = ref<Entry[]>([])
const unavailable = ref(false)
onMounted(async () => {
  if (props.directory || !api.apiBaseUrl) return
  try {
    const res = await fetch(api.apiBaseUrl.replace(/\/+$/, '') + '/api/courses', { signal: AbortSignal.timeout(9000) })
    if (!res.ok) throw new Error()
    online.value = (await res.json()).items
  } catch { unavailable.value = true }
})
const entries = computed<Entry[]>(() => [...(props.directory ?? online.value), ...courseIndex.items, ...staticDdls.items, ...props.items])
const courses = computed(() => {
  const map = new Map<string, string>()
  for (const row of entries.value) {
    if (row.courseCode && row.course && !map.has(row.courseCode)) map.set(row.courseCode, row.course)
  }
  return [...map].sort(([a], [b]) => compareCourseCodes(a, b))
})
const classes = computed(() => {
  const seen = new Map<string, Entry>()
  for (const item of entries.value) {
    const matches = code.value && item.courseCode ? item.courseCode === code.value : course.value && item.course === course.value
    if (!matches || (!item.teacher && !item.className) || item.className === '公共/统一要求') continue
    seen.set(JSON.stringify([item.teacher || '', item.className || '']), item)
  }
  return [...seen.values()]
})
function changeCourse(field: 'code' | 'course', event: Event) {
  const value = (event.target as HTMLInputElement).value
  const matches = courses.value.filter(pair => field === 'code' ? pair[0] === value.trim().toUpperCase() : pair[1] === value.trim())
  if (field === 'code') {
    code.value = value.toUpperCase()
    if (matches.length) course.value = matches[0][1]
    else if (courses.value.some(pair => pair[1] === course.value)) course.value = ''
  } else {
    course.value = value
    if (matches.length === 1) code.value = matches[0][0]
    else if (courses.value.some(pair => pair[0] === code.value)) code.value = ''
  }
  teacher.value = group.value = ''
}
function choose(item?: Entry) {
  teacher.value = item?.teacher || ''
  group.value = item?.className || ''
}
</script>

<template>
  <div v-if="unavailable" class="field-full" role="status">在线课程暂不可用，可以手动填写。</div>
  <div class="ddl-field">
    <label for="f-course">课程名称{{ upload ? ' *' : '' }}</label>
    <input id="f-course" :value="course" @input="changeCourse('course', $event)" list="course-names" maxlength="60" placeholder="选择或输入课程名称" :required="upload" />
    <datalist id="course-names"><option v-for="[id,name] in courses" :key="id" :value="name">{{ id }}</option></datalist>
  </div>
  <div class="ddl-field">
    <label for="f-course-code">课程编号{{ upload ? ' *' : '（可自动填入）' }}</label>
    <input id="f-course-code" :value="code" @input="changeCourse('code', $event)" list="course-codes" maxlength="24" placeholder="如 00332300" :required="upload" />
    <datalist id="course-codes"><option v-for="[id,name] in courses" :key="id" :value="id">{{ name }}</option></datalist>
  </div>
  <div class="field-full optional-divider">以下选填</div>
  <div v-if="classes.length" class="field-full choices">
      <button type="button" :aria-pressed="!teacher && !group" @click="choose()">全课共用</button>
      <button v-for="(item,i) in classes" :key="i" type="button"
        :aria-pressed="teacher === (item.teacher || '') && group === (item.className || '')" @click="choose(item)">
        {{ [item.teacher,item.className].filter(Boolean).join(' · ') }}
      </button>
  </div>
  <div class="ddl-field secondary-field">
    <label for="f-teacher">任课教师</label>
    <input id="f-teacher" v-model.trim="teacher" maxlength="30" list="teachers" placeholder="选择或输入姓名" />
    <datalist id="teachers"><option v-for="name in new Set(classes.map(c => c.teacher).filter(Boolean))" :key="name" :value="name" /></datalist>
  </div>
  <div class="ddl-field secondary-field">
    <label for="f-class">教学班</label>
    <input id="f-class" v-model.trim="group" maxlength="30" placeholder="如 01 班" />
  </div>
</template>
