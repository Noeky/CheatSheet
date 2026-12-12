import { onMounted, ref } from 'vue'

const key = 'pku_class_admin_passcode'

// The Worker validates the passcode on each administrative request.
export function useAdmin() {
  const adminPasscode = ref('')
  const adminInput = ref('')
  const adminError = ref('')
  const showAdminPrompt = ref(false)
  onMounted(() => {
    try { adminPasscode.value = sessionStorage.getItem(key) || '' }
    catch { /* Storage can be disabled. */ }
  })
  function setCode(value: string) {
    adminPasscode.value = value
    adminError.value = adminInput.value = ''
    showAdminPrompt.value = false
    try {
      if (value) sessionStorage.setItem(key, value)
      else sessionStorage.removeItem(key)
    } catch { /* Retain in component memory only. */ }
  }
  return {
    adminPasscode, adminInput, adminError, showAdminPrompt,
    enableAdmin: () => setCode(adminInput.value.trim()),
    exitAdmin: () => setCode('')
  }
}
