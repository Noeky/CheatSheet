<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import api from '../class-api.json'

const props = defineProps<{ id: string }>()
const password = ref('')
const message = ref('')
const busy = ref(false)
const access = ref<{ url: string; code: string }>()
let active: AbortController | undefined
let timeout: ReturnType<typeof setTimeout>

function lock() {
  active?.abort()
  clearTimeout(timeout)
  access.value = undefined
  password.value = message.value = ''
}
onMounted(() => window.addEventListener('pagehide', lock))
onUnmounted(() => {
  window.removeEventListener('pagehide', lock)
  lock()
})

async function unlock() {
  if (busy.value || !password.value.trim()) return
  busy.value = true
  message.value = ''
  active = new AbortController()
  const request = active
  const timer = setTimeout(() => request.abort(), 10000)
  try {
    const response = await fetch(api.apiBaseUrl + '/api/albums/' + props.id + '/access', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
      body: JSON.stringify({ passcode: password.value.trim() }), signal: request.signal
    })
    const data = await response.json()
    if (request.signal.aborted) return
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
    clearTimeout(timer)
    busy.value = false
    password.value = ''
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
    <input v-model="password" aria-label="班级口令" type="password" autocomplete="off"
      placeholder="输入班级口令" required :disabled="busy" />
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
input,.code { background:var(--vp-c-bg); border:1px solid var(--vp-c-divider); border-radius:9px; padding:8px 12px; font-size:14px }
input { flex:1 1 130px; min-width:0; height:40px }
.code { margin-bottom:14px }
strong { user-select:all; overflow-wrap:anywhere; letter-spacing:.08em }
button:not(.gallery-btn) { margin-left:auto; color:var(--accent); font-size:14px }
small,[role=status] { display:block; color:var(--vp-c-text-2); margin-top:8px; font-size:13px }
</style>
