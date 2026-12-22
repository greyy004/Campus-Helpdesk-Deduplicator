// Fetch wrapper for the Secluva API; keeps the sign-in token in localStorage.

const TOKEN_KEY = 'secluva.token'

// Reads, saves, and clears the sign-in token.
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

// An API failure with its HTTP status.
export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

// Sends one request and returns the parsed JSON, or null for an empty response.
async function request(method, path, body) {
  const token = tokenStore.get()
  const response = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  const data = text ? JSON.parse(text) : null

  if (!response.ok) throw new ApiError(response.status, data?.message ?? 'Request failed')

  return data
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body = {}) => request('POST', path, body),
  patch: (path, body) => request('PATCH', path, body),
}
