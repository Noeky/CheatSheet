<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import ChoiceMenu from './ChoiceMenu.vue'
import { majors } from '../../../../data/majors.mjs'
import { restoreMajor, selectMajor, selectedMajor, syncMajor } from '../major'

onMounted(() => {
  restoreMajor()
  window.addEventListener('storage', syncMajor)
})
onUnmounted(() => window.removeEventListener('storage', syncMajor))
</script>

<template>
  <ChoiceMenu id="major-select" nav label="切换专业" :model-value="selectedMajor"
    :options="[{ value: '', label: '全部专业' }, ...majors]" @update:model-value="selectMajor" />
</template>
