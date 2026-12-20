// One place for every call to the backend.

// The short-lived access token (15 minutes) lives only in memory: no other
// script can find it in localStorage, and it is gone when the tab closes.
// The long-lived refresh token is an httpOnly cookie that JavaScript cannot
// read at all; the browser sends it to /api/auth/refresh by itself.
let accessToken = null

export const setToken = (token) => {
  accessToken = token
}
export const clearToken = () => {
  accessToken = null
}

// Earlier versions stored the token in localStorage. Remove it if present.
localStorage.removeItem('landbid_token')

// Called when the session ends (refresh token expired or revoked), so the
// app can show the user as logged out. Set by AuthProvider.
let onSessionEnded = () => {}
export const setSessionEndedHandler = (handler) => {
  onSessionEnded = handler
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

// FastAPI sends errors as {"detail": "text"} or, for validation errors,
// {"detail": [{"loc": [...], "msg": "..."}]}. Turn both into one sentence.
function errorMessage(body) {
  const detail = body?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((e) => `${e.loc?.slice(1).join('.') || 'input'}: ${e.msg}`)
      .join('; ')
  }
  return 'Something went wrong. Please try again.'
}

async function postRefresh() {
  const response = await fetch('/api/auth/refresh', { method: 'POST' })
  if (!response.ok) return false
  setToken((await response.json()).access_token)
  return true
}

// Each refresh token works only once. If two refreshes ran at the same time
// with the same cookie, the backend would see the second as a stolen token
// and end the session. So:
// - within this tab, everyone waits for the one refresh already running;
// - across tabs, the Web Locks API lets only one tab refresh at a time, so
//   the next tab sends the NEW cookie the first tab just received.
let refreshInFlight = null
export function refreshAccessToken() {
  if (!refreshInFlight) {
    const run = navigator.locks
      ? navigator.locks.request('landbid-refresh', postRefresh)
      : postRefresh()
    refreshInFlight = run
      .catch(() => false)
      .then((ok) => {
        if (!ok) clearToken()
        return ok
      })
      .finally(() => {
        refreshInFlight = null
      })
  }
  return refreshInFlight
}

async function send(path, method, body) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`
  return fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

export async function api(path, { method = 'GET', body } = {}) {
  let response = await send(path, method, body)

  // 401 on a normal call usually means the 15-minute access token expired.
  // Get a new one with the refresh cookie and try once more.
  if (response.status === 401 && accessToken && !path.startsWith('/api/auth/')) {
    if (await refreshAccessToken()) {
      response = await send(path, method, body)
    } else {
      onSessionEnded()
    }
  }

  const data = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(response.status, errorMessage(data))
  return data
}
