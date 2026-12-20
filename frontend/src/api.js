// One place for every call to the backend.

const TOKEN_KEY = 'landbid_token'

// For now the access token is kept in localStorage so a page refresh keeps you
// logged in. Any script on the page can read localStorage, so the refresh-token
// step will move the long-lived token into an httpOnly cookie instead.
export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token)
export const clearToken = () => localStorage.removeItem(TOKEN_KEY)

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

export async function api(path, { method = 'GET', body } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  const data = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(response.status, errorMessage(data))
  return data
}
