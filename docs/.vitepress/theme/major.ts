import { readonly, ref } from 'vue'
import { majors } from '../../../data/majors.mjs'

const key = 'cheatsheet.major'
const current = ref('')
export const selectedMajor = readonly(current)

export function restoreMajor() {
  try {
    const saved = localStorage.getItem(key)
    current.value = saved && majors.includes(saved) ? saved : ''
  } catch { /* Keep the current selection when storage is disabled. */ }
}

export function selectMajor(value: string) {
  current.value = majors.includes(value) ? value : ''
  try {
    if (current.value) localStorage.setItem(key, current.value)
    else localStorage.removeItem(key)
  } catch { /* In-memory selection still works across page navigation. */ }
}

export function syncMajor(event: StorageEvent) {
  if (event.key === key || event.key === null) restoreMajor()
}
