<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute } from 'vitepress'
import { closePrompt, isAdmin, login, logout, promptOpen, restoreSession, signedIn } from '../classSession'

const route = useRoute()
const dialog = ref<HTMLDialogElement>()
const password = ref('')
const error = ref('')
const busy = ref(false)
let pending: AbortController | undefined
onMounted(restoreSession)
watch(() => route.path, closePrompt)
watch(promptOpen, open => {
  if (open) dialog.value?.showModal()
  else {
    pending?.abort()
    password.value = error.value = ''
    dialog.value?.close()
  }
}, { flush: 'post' })

async function submit() {
  if (signedIn.value) {
    await logout()
    return
  }
  if (busy.value || !password.value.trim()) return
  busy.value = true
  error.value = ''
  const request = pending = new AbortController()
  try {
    const message = await login(password.value.trim(), AbortSignal.any([request.signal, AbortSignal.timeout(10000)]))
    if (message) error.value = message
  } catch {
    if (!request.signal.aborted) error.value = '登录服务暂不可用，请稍后重试'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <button class="member" @click="promptOpen = true">{{ isAdmin ? '管理员' : signedIn ? '已登录' : '班级登录' }}</button>
  <dialog ref="dialog" aria-labelledby="login-heading" @cancel.prevent="closePrompt" @click.self="closePrompt">
    <form @submit.prevent="submit">
      <h2 id="login-heading">{{ isAdmin ? '管理员已登录' : signedIn ? '已登录班级' : '班级登录' }}</h2>
      <p>当前标签页有效，{{ isAdmin ? '最长 2 小时' : signedIn ? '最长 12 小时' : '班级 12 小时，管理员 2 小时' }}。</p>
      <input v-if="!signedIn" v-model="password" autofocus required type="password" autocomplete="off"
        placeholder="输入班级口令" aria-label="班级口令" :disabled="busy" />
      <div v-if="error" role="alert">{{ error }}</div>
      <footer>
        <button type="button" @click="closePrompt">取消</button>
        <button type="submit" :disabled="busy">{{ signedIn ? '退出登录' : busy ? '登录中…' : '登录' }}</button>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
.member { flex: none; color: var(--vp-c-brand-1); font-size: 14px; font-weight: 600; margin-left: 14px; }
dialog { margin: auto; padding: 0; border: 0; border-radius: 16px; background: var(--vp-c-bg); color: var(--vp-c-text-1); width: min(360px, 92vw); }
dialog::backdrop { background: #10162366; }
form { padding: 24px; font-size: 14px; }
h2 { font-size: 20px; font-weight: 600; }
p { margin: 8px 0 0; color: var(--vp-c-text-2); }
input { width: 100%; margin-top: 18px; border: 1px solid var(--vp-c-divider); border-radius: 8px; padding: 9px 12px; font-size: 16px; }
input:focus { outline: 2px solid var(--vp-c-brand-1); }
[role=alert] { color: var(--vp-c-danger-1); margin-top: 8px; }
footer { display: flex; justify-content: end; gap: 10px; margin-top: 22px; }
footer button { padding: 8px 16px; border-radius: 8px; }
button[type=submit] { background: var(--accent); color: white; }
@media (max-width: 480px) { .member { font-size: 13px; margin-left: 4px; } }
</style>
