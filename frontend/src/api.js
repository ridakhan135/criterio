/**
 * Thin API client.
 * Auth cookie is sent automatically by the browser (httpOnly, SameSite=lax).
 * No need to manually attach a token — just set credentials: 'include'.
 */

const BASE = import.meta.env.VITE_API_URL || ''

async function request(method, path, body) {
  const isForm = body instanceof FormData
  const headers = {
    ...(!isForm && body ? { 'Content-Type': 'application/json' } : {}),
  }

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    credentials: 'include',   // sends the httpOnly cookie on every request
    body: isForm ? body : body ? JSON.stringify(body) : undefined,
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    // If 401, redirect to login
    if (res.status === 401) {
      localStorage.removeItem('criterio_user')
      window.location.href = '/login'
    }
    throw new Error(err.detail || 'Request failed')
  }

  return res.json()
}

export const api = {
  get:    (path)       => request('GET', path),
  post:   (path, body) => request('POST', path, body),
  patch:  (path, body) => request('PATCH', path, body),
  delete: (path)       => request('DELETE', path),
}
