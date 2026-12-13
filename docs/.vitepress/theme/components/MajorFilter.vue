<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { majors } from '../../../../data/majors.mjs'
import { restoreMajor, selectMajor, selectedMajor, syncMajor } from '../major'

onMounted(() => {
  restoreMajor()
  window.addEventListener('storage', syncMajor)
})
onUnmounted(() => window.removeEventListener('storage', syncMajor))
</script>

<template>
  <label class="major-filter">
    <span class="full">{{ selectedMajor || '全部专业' }}</span>
    <span class="short">{{ selectedMajor === '理论与应用力学' ? '理力' : selectedMajor || '全部专业' }}</span>
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="m2 4 4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
    </svg>
    <select aria-label="切换专业" :value="selectedMajor" @change="selectMajor(($event.target as HTMLSelectElement).value)">
      <option value="">全部专业</option>
      <option v-for="major in majors" :key="major" :value="major">{{ major }}</option>
    </select>
  </label>
</template>

<style scoped>
.major-filter {
  position: relative; display: inline-flex; align-items: center; flex: none;
  gap: 6px; padding: 5px 10px; margin-left: 12px; border-radius: 8px;
  background: var(--vp-c-brand-soft); color: var(--vp-c-brand-1);
  font-size: 13px; font-weight: 600; line-height: 22px; white-space: nowrap;
}
.major-filter:focus-within { outline: 2px solid var(--vp-c-brand-1); outline-offset: 2px; }
select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; font-size: 16px; }
.short { display: none; }
@media (max-width: 500px), (min-width: 768px) and (max-width: 890px) {
  .full { display: none; }
  .short { display: inline; }
}
@media (max-width: 960px) {
  .major-filter { padding: 4px 6px; gap: 4px; margin-left: 4px; }
}
</style>
