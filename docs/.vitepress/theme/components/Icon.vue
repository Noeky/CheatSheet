<script setup lang="ts">
const paths = {
  book: 'M3 5Q8 4 12 7Q16 4 21 5V19Q16 18 12 21Q8 18 3 19ZM12 7V21',
  bell: 'M5 11Q5 4 12 4T19 11Q19 15 21 17H3Q5 15 5 11ZM10 20Q12 22 14 20M12 2V4',
  image: 'M5 4H19Q21 4 21 6V18Q21 20 19 20H5Q3 20 3 18V6Q3 4 5 4ZM3 17L9 11L13 15L16 12L21 17M16 8a1 1 0 1 1-2 0a1 1 0 1 1 2 0',
  chat: 'M8 18L4 21V16Q2 14 2 11C2 0 22 0 22 11Q22 20 8 18ZM8 9H16M8 13H13',
  arrow: 'M4 12H20M14 6L20 12L14 18',
  upload: 'M12 16V3M6 9L12 3L18 9M4 16V20H20V16',
  check: 'M5 5H19Q21 5 21 7V19Q21 21 19 21H5Q3 21 3 19V7Q3 5 5 5ZM3 10H21M8 3V7M16 3V7M9 15L11 17L15 13',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0a7.5 7.5 0 1 1 15 0M16 16L21 21'
}
defineProps<{ name: keyof typeof paths }>()
</script>
<template>
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path :d="paths[name]" /></svg>
</template>
