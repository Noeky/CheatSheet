<script setup lang="ts">
import { majors } from '../../../../data/majors.mjs'
const selected = defineModel<string>({ required: true })
</script>

<template>
  <div class="major-filter" role="group" aria-label="按专业筛选">
    <button v-for="major in ['', ...majors]" :key="major" type="button"
      :aria-pressed="selected === major" @click="selected = major">
      {{ major || '全部' }}
    </button>
  </div>
</template>

<style scoped>
.major-filter { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 18px; }
button { font-size: 14px; line-height: 1.6; padding: 6px 14px; color: var(--vp-c-text-2); border-radius: 8px; }
button:hover { background: var(--vp-c-bg-soft); }
button[aria-pressed=true] { background: var(--vp-c-brand-soft); color: var(--vp-c-brand-1); font-weight: 600; }
@media (max-width: 480px) {
  button { padding: 6px 7px; font-size: 13px; }
}
</style>
