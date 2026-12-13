<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import localSearchIndex from '@localSearchIndex'
import MiniSearch from 'minisearch'
import catalog from '../../data/course-index.json'
import api from '../class-api.json'
import { courseDetailLink, compareCourseCodes } from '../ddlCourses.mjs'
import Icon from './Icon.vue'

import { courseMajors, majorLabel } from '../../../../data/majors.mjs'
type Course = { majors?: string[]; courseCode: string; course: string; department?: string; link?: string }
type Hit = { title: string; detail: string; href: string }
const emit = defineEmits<{ close: [] }>()
const { localeIndex } = useData()
const dialog = ref<HTMLDialogElement>()
const query = ref('')
const selected = ref(0)
const index = shallowRef<MiniSearch>()
const online = shallowRef<Course[]>([])
const pending = ref(2)
const warnings = ref<string[]>([])
const controller = new AbortController()

async function loadPages() {
  try {
    const data = await localSearchIndex[localeIndex.value]()
    index.value = MiniSearch.loadJSON(data.default, {
      fields: ['title', 'titles', 'text'], storeFields: ['title', 'titles'],
      searchOptions: { prefix: true, fuzzy: 0.2, boost: { title: 4, text: 2 } }
    })
  } catch { warnings.value.push('站内页面索引加载失败') }
  finally { pending.value-- }
}

async function loadCourses() {
  const timer = setTimeout(() => controller.abort(), 6000)
  try {
    if (!api.apiBaseUrl) return
    const res = await fetch(api.apiBaseUrl + '/api/courses', { signal: controller.signal })
    if (!res.ok) throw new Error()
    const data = await res.json()
    if (!Array.isArray(data.items)) throw new Error()
    online.value = data.items
  } catch { warnings.value.push('在线课程暂不可用') }
  finally { clearTimeout(timer); pending.value-- }
}

onMounted(() => {
  dialog.value?.showModal()
  loadPages()
  loadCourses()
})
onUnmounted(() => controller.abort())

const courses = computed(() => {
  const byCode = new Map<string, Course>()
  for (const item of [...online.value, ...catalog.items] as Course[]) {
    const code = item.courseCode?.trim().toUpperCase()
    if (!code) continue
    const existing = byCode.get(code)
    if (existing?.link && !item.link?.endsWith('/')) continue
    byCode.set(code, { ...item, majors: existing?.majors ?? item.majors, courseCode: code, course: existing?.course || item.course, department: existing?.department || item.department })
  }
  return [...byCode.values()].sort((a, b) => compareCourseCodes(a.courseCode, b.courseCode))
})

const hits = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return []
  const matches: Hit[] = []
  for (const row of courses.value) {
    const { course, courseCode, department, link } = row
    if (![course, courseCode, department, ...courseMajors(row)].some(v => v?.toLowerCase().includes(q))) continue
    matches.push({
      title: course || courseCode,
      detail: ['课程', courseCode, majorLabel(row) || department, !link && '暂无资料'].filter(Boolean).join(' · '),
      href: withBase(link || courseDetailLink(courseCode))
    })
  }
  const pages = index.value?.search(q) || []
  for (const page of pages) {
    if (matches.some(m => m.href === page.id.split('#')[0] && m.title === page.title)) continue
    matches.push({ title: page.title, detail: page.titles.join(' › ') || '站内页面', href: page.id })
  }
  return matches.slice(0, 30)
})

watch(query, () => { selected.value = 0 })
function navigate(e: KeyboardEvent) {
  if (e.isComposing || !hits.value.length) return
  if (e.key === 'Enter') {
    e.preventDefault()
    dialog.value?.querySelector<HTMLAnchorElement>('.active')?.click()
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    const n = hits.value.length
    selected.value = (selected.value + (e.key === 'ArrowDown' ? 1 : -1) + n) % n
    nextTick(() => dialog.value?.querySelector('.active')?.scrollIntoView({ block: 'nearest' }))
  }
}
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" aria-label="搜索全站" @close="emit('close')" @click.self="dialog?.close()">
      <div class="bar">
        <Icon name="search" />
        <input v-model="query" autofocus type="search" aria-label="搜索全站" placeholder="搜索课程、编号、院系或站内内容"
          aria-controls="search-results" :aria-activedescendant="hits.length ? 'hit-' + selected : undefined"
          @keydown="navigate" />
        <button @click="dialog?.close()">关闭</button>
      </div>
      <div id="search-results" role="listbox" aria-label="搜索结果">
        <a v-for="(hit, i) in hits" :key="hit.href" :id="'hit-' + i" :href="hit.href" target="_self"
          role="option" :aria-selected="selected === i" :class="{ active: selected === i }"
          @focus="selected = i" @mousemove="selected = i" @click="emit('close')">
          <span>{{ hit.title }}<small>{{ hit.detail }}</small></span><Icon name="arrow" />
        </a>
      </div>
      <footer role="status">
        <span v-if="pending">正在加载搜索数据…</span>
        <span v-else-if="query.trim() && !hits.length">未找到相关结果</span>
        <span v-else>↑ ↓ 切换　Enter 打开　Esc 关闭</span>
        <span v-for="warning in warnings" :key="warning">{{ warning }}</span>
      </footer>
    </dialog>
  </Teleport>
</template>

<style scoped>
dialog { margin: 10dvh auto auto; width: min(620px, 94vw); padding: 0; border: 1px solid var(--vp-c-divider); border-radius: 18px; background: var(--panel); color: var(--vp-c-text-1); box-shadow: 0 16px 64px #23122230 }
dialog::backdrop { background: #17111f66; backdrop-filter: blur(3px) }
.bar, a, footer { display: flex; align-items: center; gap: 12px; padding: 14px 18px }
.bar { color: var(--accent); border-bottom: 1px solid var(--vp-c-divider) }
input { flex: 1; min-width: 0; font-size: 16px; color: var(--vp-c-text-1); outline: none }
button { font-size: 14px; padding: 4px }
#search-results { overflow: auto; max-height: 54dvh; overscroll-behavior: contain }
a { margin: 6px; padding: 10px 12px; justify-content: space-between; border-radius: 10px; overflow-wrap: anywhere; font-weight: 600 }
a.active { background: var(--vp-c-brand-soft); color: var(--vp-c-brand-1) }
svg { flex: none }
small, footer { color: var(--vp-c-text-2); font-weight: 400; font-size: 13px }
small { display: block }
footer { flex-wrap: wrap; justify-content: space-between; padding-block: 10px }
</style>
