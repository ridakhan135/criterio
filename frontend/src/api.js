const BASE = import.meta.env.VITE_API_URL || ''

async function request(method, path, body) {
  const isForm = body instanceof FormData
  const headers = {
    ...(!isForm && body ? { 'Content-Type': 'application/json' } : {}),
  }

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    credentials: 'include',
    body: isForm ? body : body ? JSON.stringify(body) : undefined,
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    if (res.status === 401) {
      localStorage.removeItem('criterio_user')
      window.location.href = '/login'
    }
    // FastAPI 422s return detail as an array of validation errors
    const detail = Array.isArray(err.detail)
      ? err.detail.map(e => e.msg).join(', ')
      : err.detail
    throw new Error(detail || 'Request failed')
  }

  return res.json()
}

export const api = {
  get:    (path)       => request('GET', path),
  post:   (path, body) => request('POST', path, body),
  patch:  (path, body) => request('PATCH', path, body),
  delete: (path)       => request('DELETE', path),
}
