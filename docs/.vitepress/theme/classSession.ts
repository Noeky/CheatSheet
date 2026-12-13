import { computed, ref } from 'vue'
import api from './class-api.json'

type Session = { token: string; expiresAt: number; role: 'admin' | 'member' }
const key = 'cheatsheet.classSession'
const endpoint = api.apiBaseUrl + '/api/session'
const session = ref<Session>()
export const isAdmin = computed(() => session.value?.role === 'admin')
export const signedIn = computed(() => !!session.value)
export const promptOpen = ref(false)
let finish: ((ok: boolean) => void) | undefined
let timer: number

function setSession(value?: Session) {
  clearTimeout(timer)
  session.value = value
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value))
    else sessionStorage.removeItem(key)
  } catch { /* Keep in memory when storage is disabled. */ }
  if (value) timer = window.setTimeout(() => setSession(), value.expiresAt - Date.now())
}

export function restoreSession() {
  try {
    sessionStorage.removeItem('pku_class_admin_passcode')
    const data = JSON.parse(sessionStorage.getItem(key) || 'null')
    if (/^[a-f0-9]{64}$/.test(data?.token) && data.expiresAt > Date.now()) setSession(data)
    else setSession()
  } catch { /* Storage may be disabled. */ }
}

export function closePrompt() {
  promptOpen.value = false
  finish?.(signedIn.value)
  finish = undefined
}

export async function login(passcode: string, signal: AbortSignal) {
  const res = await fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }), signal, cache: 'no-store'
  })
  const data = await res.json()
  if (signal.aborted) return
  if (!res.ok) return data.error || '登录失败，请重试'
  if (!/^[a-f0-9]{64}$/.test(data.token) || !(data.expiresAt > Date.now())) throw new Error()
  setSession(data)
  closePrompt()
}

export async function logout() {
  const token = session.value?.token
  setSession()
  closePrompt()
  if (token) await fetch(endpoint, {
    method: 'DELETE', headers: { Authorization: 'Bearer ' + token }, keepalive: true
  }).catch(() => {})
}

// Only repeat a submission after an explicit rejection before any write.
export async function memberRequest(path: string, body?: object, method: 'POST' | 'PUT' | 'DELETE' = 'POST', signal?: AbortSignal): Promise<Response | undefined> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (method !== 'POST') {
      if (!session.value || session.value.expiresAt <= Date.now()) {
        setSession()
        return new Response(null, { status: 401 })
      }
      if (!isAdmin.value && !path.startsWith('/api/ddls/')) return new Response(null, { status: 403 })
    }
    if (!session.value || session.value.expiresAt <= Date.now()) {
      setSession()
      if (finish) return
      promptOpen.value = true
      if (!await new Promise<boolean>(resolve => { finish = resolve })) return
    }
    const current = session.value
    if (!current || signal?.aborted) return
    const response = await fetch(api.apiBaseUrl + path, {
      method, cache: 'no-store', body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + current.token },
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000)
    })
    if (current !== session.value) return
    if (response.status !== 401) return response
    setSession()
    if (attempt || method !== 'POST') return response
  }
}
