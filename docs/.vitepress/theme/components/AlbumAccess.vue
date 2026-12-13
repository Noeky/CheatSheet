<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { memberRequest, signedIn } from '../classSession'

const props = defineProps<{ id: string }>()
const message = ref('')
const busy = ref(false)
const access = ref<{ url: string; code: string }>()
let active: AbortController | undefined
let timeout: ReturnType<typeof setTimeout>

function lock() {
  active?.abort()
  clearTimeout(timeout)
  access.value = undefined
  message.value = ''
}
watch(signedIn, ok => { if (!ok && access.value) lock() })
onMounted(() => window.addEventListener('pagehide', lock))
onUnmounted(() => {
  window.removeEventListener('pagehide', lock)
  lock()
})

async function unlock() {
  if (busy.value) return
  busy.value = true
  message.value = ''
  active = new AbortController()
  const request = active
  try {
    const response = await memberRequest('/api/albums/' + props.id + '/access', {}, 'POST', request.signal)
    if (!response) return
    const data = await response.json()
    if (request.signal.aborted || !signedIn.value) return
    if (!response.ok) {
      message.value = data.error || '验证失败，请稍后再试'
      return
    }
    if (!data.code || !/^https:\/\/disk\.pku\.edu\.cn\/link\/[A-Za-z0-9_-]+$/.test(data.url)) throw new Error()
    access.value = data
    timeout = setTimeout(lock, 120000)
  } catch {
    message.value = '暂时无法连接相册服务，请稍后重试'
  } finally {
    busy.value = false
  }
}

async function copyCode() {
  if (!access.value) return
  try {
    await navigator.clipboard.writeText(access.value.code)
    message.value = '提取码已复制'
  } catch { message.value = '请选中提取码手动复制' }
}
</script>

<template>
  <form v-if="!access" @submit.prevent="unlock" autocomplete="off">
    <button class="gallery-btn" :disabled="busy">{{ busy ? '验证中…' : '查看提取码' }}</button>
  </form>
  <template v-else>
    <div class="code">提取码 <strong>{{ access.code }}</strong><button @click="copyCode">复制</button></div>
    <div class="actions">
      <a class="gallery-btn" :href="access.url" target="_blank" rel="noopener noreferrer">打开北大网盘 ↗</a>
      <button @click="lock">收起</button>
    </div>
    <small>2 分钟后自动收起</small>
  </template>
  <div v-if="message" role="status">{{ message }}</div>
</template>

<style scoped>
form,.actions,.code { display:flex; flex-wrap:wrap; align-items:center; gap:10px }
.code { background:var(--vp-c-bg); border:1px solid var(--vp-c-divider); border-radius:9px; padding:8px 12px; font-size:14px }
.code { margin-bottom:14px }
strong { user-select:all; overflow-wrap:anywhere; letter-spacing:.08em }
button:not(.gallery-btn) { margin-left:auto; color:var(--accent); font-size:14px }
small,[role=status] { display:block; color:var(--vp-c-text-2); margin-top:8px; font-size:13px }
</style>
