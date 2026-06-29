const BASE = import.meta.env.VITE_API_URL || ''

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

async function attempt(method, path, body) {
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
    const e = new Error(detail || 'Request failed')
    e.status = res.status
    throw e
  }

  return res.json()
}

async function request(method, path, body) {
  // GET is idempotent — retry a couple of times on transient failures
  // (network blip or 5xx) to ride out the shared backend client's occasional
  // pool errors under concurrent load. Mutations are never retried.
  const retries = method === 'GET' ? 2 : 0
  for (let i = 0; ; i++) {
    try {
      return await attempt(method, path, body)
    } catch (err) {
      const transient = err.status === undefined || err.status >= 500
      if (i >= retries || !transient) throw err
      await sleep(200 * (i + 1))
    }
  }
}

export const api = {
  get:    (path)       => request('GET', path),
  post:   (path, body) => request('POST', path, body),
  patch:  (path, body) => request('PATCH', path, body),
  delete: (path)       => request('DELETE', path),
}
