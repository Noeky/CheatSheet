<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import ChoiceMenu from './ChoiceMenu.vue'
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
const courseChoices = computed(() => courses.value.map(([id, name]) => ({
  value: id, label: name, detail: id
})))
const teachers = computed(() => [...new Set(classes.value.map(c => c.teacher).filter((t): t is string => !!t))])
const groups = computed(() => [...new Set(classes.value
  .filter(c => !teacher.value || c.teacher === teacher.value)
  .map(c => c.className).filter((g): g is string => !!g))])

function pickCourse(item: {value: string; label: string}) {
  if (code.value !== item.value) choose()
  code.value = item.value
  course.value = item.label
}
function changeCourse(field: 'code' | 'course', value: string) {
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
    <ChoiceMenu id="f-course" editable label="课程名称" :maxlength="60" placeholder="选择或输入课程名称"
      :options="courseChoices" :model-value="course" :selected-value="code" :required="upload"
      @update:model-value="changeCourse('course', $event)" @choose="pickCourse" />
  </div>
  <div class="ddl-field">
    <label for="f-course-code">课程编号{{ upload ? ' *' : '（可自动填入）' }}</label>
    <ChoiceMenu id="f-course-code" editable label="课程编号" :maxlength="24" placeholder="选择或输入编号"
      :options="courseChoices" :model-value="code" :selected-value="code" :required="upload"
      @update:model-value="changeCourse('code', $event)" @choose="pickCourse" />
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
    <ChoiceMenu id="f-teacher" editable label="任课教师" :maxlength="30" placeholder="选择或输入姓名"
      :options="teachers" :model-value="teacher"
      @update:model-value="teacher = $event.trim()" @choose="teacher = $event.value" />
  </div>
  <div class="ddl-field secondary-field">
    <label for="f-class">教学班</label>
    <ChoiceMenu id="f-class" editable label="教学班" :maxlength="30" placeholder="如 01 班"
      :options="groups" :model-value="group"
      @update:model-value="group = $event.trim()" @choose="group = $event.value" />
  </div>
</template>
