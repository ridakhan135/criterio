import { api } from './api'

export async function login(email, password) {
  const data = await api.post('/api/company/auth/login', { email, password })
  localStorage.setItem(
    'criterio_user',
    JSON.stringify({ user_id: data.user_id, email: data.email })
  )
  return data
}

export async function signup(email, password) {
  return api.post('/api/company/auth/signup', { email, password })
}

// Sign up then immediately log in (works when email confirmation is OFF).
// Returns true if auto-login succeeded, false if confirmation is required.
export async function signupAndLogin(email, password) {
  await signup(email, password)
  try {
    await login(email, password)
    return true
  } catch {
    return false // email confirmation is on — user must confirm first
  }
}

export async function logout() {
  await api.post('/api/company/auth/logout', {}).catch(() => {})
  localStorage.removeItem('criterio_user')
  window.location.href = '/login'
}

export function isLoggedIn() {
  return !!localStorage.getItem('criterio_user')
}

export function getUser() {
  try {
    return JSON.parse(localStorage.getItem('criterio_user'))
  } catch {
    return null
  }
}
