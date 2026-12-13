<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import Icon from './Icon.vue'

type Choice = { value: string; label: string; detail?: string }
const props = defineProps<{
  id: string
  label: string
  options: (string | Choice)[]
  modelValue: string
  selectedValue?: string
  editable?: boolean
  searchable?: boolean
  placeholder?: string
  maxlength?: number
  required?: boolean
  nav?: boolean
}>()
const emit = defineEmits<{
  'update:modelValue': [value: string]
  choose: [item: Choice]
}>()
const anchor = ref<HTMLElement>()
const control = ref<HTMLElement>()
const panel = ref<HTMLElement>()
const search = ref<HTMLInputElement>()
const open = ref(false)
const query = ref('')
const active = ref(-1)
const style = ref({})
const options = computed(() => props.options.map(item =>
  typeof item === 'string' ? { value: item, label: item, detail: '' } : item))
const selected = computed(() => props.selectedValue ?? props.modelValue)
const current = computed(() => options.value.find(item => item.value === selected.value))
const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return q ? options.value.filter(item => [item.label, item.detail, item.value].some(v => v?.toLowerCase().includes(q))) : options.value
})
const listId = computed(() => props.id + '-options')
const activeId = computed(() => open.value && active.value >= 0 ? listId.value + '-' + active.value : undefined)

function position() {
  if (!anchor.value || !open.value) return
  const r = anchor.value.getBoundingClientRect()
  const view = window.visualViewport
  const top = view?.offsetTop || 0
  const end = top + (view?.height || window.innerHeight)
  const edge = document.documentElement.clientWidth - 10
  const width = Math.min(edge - 10, Math.max(r.width, props.searchable || props.options.some(o => typeof o !== 'string' && o.detail) ? 308 : 192))
  const above = r.top - top - 14
  const below = end - r.bottom - 14
  const flip = below < Math.min(320, options.value.length * 42 + 16) && above > below
  style.value = {
    width: width + 'px',
    left: Math.max(10, Math.min(edge - width, props.nav ? r.right - width : r.left)) + 'px',
    top: (flip ? r.top - 6 : r.bottom + 6) + 'px',
    transform: flip ? 'translateY(-100%)' : undefined,
    maxHeight: Math.max(70, Math.min(336, flip ? above : below)) + 'px'
  }
}
function outside(event: Event) {
  const target = event.target as Node
  if (!anchor.value?.contains(target) && !panel.value?.contains(target)) close()
}
function cleanup() {
  document.removeEventListener('pointerdown', outside, true)
  document.removeEventListener('focusin', outside)
  window.removeEventListener('resize', position)
  window.removeEventListener('scroll', position, true)
  window.visualViewport?.removeEventListener('resize', position)
  window.visualViewport?.removeEventListener('scroll', position)
}
onUnmounted(cleanup)
function close(restore = false) {
  open.value = false
  cleanup()
  if (restore) control.value?.focus({ preventScroll: true })
}
function reveal() {
  nextTick(() => {
    const row = panel.value?.querySelector<HTMLElement>('[data-active=true]')
    if (row) row.scrollIntoView({ block: 'nearest' })
  })
}
function show() {
  if (open.value || (props.editable && !options.value.length)) return
  query.value = ''
  open.value = true
  active.value = current.value ? options.value.indexOf(current.value) : -1
  position()
  document.addEventListener('pointerdown', outside, true)
  document.addEventListener('focusin', outside)
  window.addEventListener('resize', position)
  window.addEventListener('scroll', position, true)
  window.visualViewport?.addEventListener('resize', position)
  window.visualViewport?.addEventListener('scroll', position)
  nextTick(() => search.value?.focus({ preventScroll: true }))
  reveal()
}
function choose(item: Choice) {
  if (!props.editable) emit('update:modelValue', item.value)
  emit('choose', item)
  close(true)
}
function type(event: Event) {
  const value = (event.target as HTMLInputElement).value
  show()
  query.value = value
  emit('update:modelValue', value)
}
function toggleSuggestions() {
  if (open.value) close(true)
  else {
    control.value?.focus({ preventScroll: true })
    show()
  }
}
watch(query, () => {
  active.value = props.searchable && filtered.value.length ? 0 : -1
  if (panel.value) panel.value.querySelector('[role=listbox]')?.scrollTo(0, 0)
}, { flush: 'sync' })
function key(event: KeyboardEvent) {
  if (event.isComposing) return
  if (event.key === 'Tab') {
    if (search.value === event.target) control.value?.focus()
    close()
    return
  }
  if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    event.stopPropagation()
    close(true)
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    show()
    const n = filtered.value.length
    if (!n) return
    active.value = event.key === 'ArrowDown' ? (active.value + 1) % n : active.value <= 0 ? n - 1 : active.value - 1
    reveal()
  } else if (open.value && event.key === 'Enter') {
    event.preventDefault()
    const item = filtered.value[active.value] ??
      (props.editable && query.value && filtered.value.length === 1 ? filtered.value[0] : undefined)
    if (item) choose(item)
    else close(true)
  }
}
</script>

<template>
  <div ref="anchor" class="picker" :class="{ nav, expanded: open }" @keydown="key">
    <input v-if="editable" :id="id" ref="control" role="combobox" autocomplete="off" aria-autocomplete="list"
      :aria-label="label" :aria-expanded="open" :aria-controls="open ? listId : undefined" :aria-activedescendant="activeId"
      :value="modelValue" :placeholder="placeholder" :maxlength="maxlength" :required="required"
      @click="show" @input="type" />
    <button v-else :id="id" ref="control" type="button" class="trigger" aria-haspopup="listbox"
      :aria-label="label + '，' + current?.label" :aria-expanded="open" :aria-controls="open ? listId : undefined"
      :aria-activedescendant="activeId" @click="open ? close() : show()">
      <span class="value">{{ current?.label || label }}</span>
      <span v-if="nav" class="short">{{ modelValue === '理论与应用力学' ? '理力' : current?.label }}</span>
    </button>
    <button v-if="editable && options.length" type="button" tabindex="-1" class="toggle"
      :aria-label="(open ? '收起' : '展开') + label" :aria-expanded="open" @mousedown.prevent @click="toggleSuggestions" />
    <svg v-if="!editable || options.length" class="caret" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  </div>
  <Teleport v-if="open" to="body">
    <div ref="panel" class="pick-panel" :style="style" @keydown="key">
      <div v-if="searchable" class="lookup">
        <Icon name="search" />
        <input ref="search" v-model="query" role="combobox" autocomplete="off" aria-expanded="true"
          :aria-controls="listId" :aria-activedescendant="activeId" :aria-label="placeholder" :placeholder="placeholder" />
      </div>
      <div :id="listId" role="listbox" :aria-label="label" class="pick-list">
        <div v-for="(item,i) in filtered" :id="listId+'-'+i" :key="item.value" role="option"
          :aria-selected="item.value === selected" :data-active="active === i"
          @mousedown.prevent @click="choose(item)">
          <span>{{ item.label }}</span>
          <small v-if="item.detail">{{ item.detail }}</small>
          <svg v-if="item.value === selected" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="m3 8 3 3 7-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
      </div>
      <div v-if="!filtered.length" class="empty">{{ editable ? '使用手动填写的内容' : '未找到匹配项' }}</div>
    </div>
  </Teleport>
</template>

<style scoped>
.picker { position: relative; min-width: 0; }
.trigger {
  display: flex; align-items: center; width: 100%; min-width: 0; height: 41px; padding: 0 34px 0 12px;
  background: var(--panel); color: var(--vp-c-text-1); border: 1px solid var(--vp-c-divider);
  border-radius: 9px; font-size: 14px; line-height: 22px; transition: border-color .15s, box-shadow .15s;
}
.value { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.picker input:has(+ .toggle) { padding-right: 36px; }
.toggle { position: absolute; inset: 0 0 0 auto; width: 36px; }
.picker.expanded :is(input,.trigger):focus-visible { outline: none; }
.caret { position: absolute; top: 50%; right: 12px; transform: translateY(-50%); color: var(--vp-c-text-2); pointer-events: none; transition: transform .16s; }
.expanded .caret { transform: translateY(-50%) rotate(180deg); color: var(--vp-c-brand-1); }
.trigger:hover, .expanded :is(.trigger,input) { border-color: var(--vp-c-brand-1); }
.expanded :is(.trigger,input) { box-shadow: 0 0 0 3px var(--vp-c-brand-soft); }
.nav { flex: none; margin-left: 12px; }
.nav .trigger:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 2px; }
.nav .trigger { height: 32px; font-size: 13px; font-weight: 600; border: 0; color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft); padding: 0 28px 0 10px; }
.nav .caret { color: var(--vp-c-brand-1); right: 9px; width: 12px; }
.short { display: none; }
.pick-panel {
  position: fixed; z-index: 1100; display: flex; flex-direction: column; padding: 5px;
  border: 1px solid var(--vp-c-divider); border-radius: 13px; background: var(--panel);
  box-shadow: 0 12px 36px #2817211a,0 2px 6px #28172109; font-size: 14px; line-height: 21px;
}
.pick-list { overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
[role=option] { display: flex; align-items: center; gap: 10px; border-radius: 8px; padding: 9px 10px; cursor: pointer; color: var(--vp-c-text-1); }
[role=option] span { flex: 1; overflow-wrap: anywhere; }
[role=option] small { font: 12px/1.5 var(--vp-font-family-mono); letter-spacing: .02em; color: var(--vp-c-text-2); }
[role=option]:hover, [role=option][data-active=true] { background: var(--vp-c-bg-soft); }
[role=option][aria-selected=true] { background: var(--vp-c-brand-soft); color: var(--vp-c-brand-1); font-weight: 600; }
.lookup { display: flex; align-items: center; gap: 8px; padding: 7px 10px 10px; margin-bottom: 4px; border-bottom: 1px solid var(--vp-c-divider); color: var(--vp-c-text-2); }
.lookup svg { width: 16px; flex: none; }
.lookup input { min-width: 0; width: 100%; outline: none; color: var(--vp-c-text-1); }
.empty { text-align: center; padding: 12px; color: var(--vp-c-text-2); font-size: 13px; }
@media (max-width: 500px), (min-width: 768px) and (max-width: 890px) {
  .nav .value { display: none; }
  .short { display: inline; }
}
@media (max-width: 960px) {
  .nav { margin-left: 4px; }
  .nav .trigger { height: 30px; padding: 0 22px 0 6px; }
  .nav .caret { right: 6px; }
}
@media (max-width: 640px) {
  [role=option] { min-height: 44px; }
  .lookup input { font-size: 16px; }
}
</style>
