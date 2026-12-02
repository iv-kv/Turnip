// Small helpers for calling the Turnip API.
// All URLs start with /api — Vite forwards them to the backend (see vite.config.ts).

export type UserRole = 'engineer' | 'admin'

export type User = {
  id: number
  name: string
  email: string
  role: UserRole
  created_at: string
}

export type Deviation = {
  id: number
  title: string
  photo_path: string | null
  latitude: number
  longitude: number
  project_id: number
  reporter_id: number
  created_at: string
}

/** Thrown when the API answers with an error status (4xx/5xx). */
export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// --- Login token (JWT) ---
// Kept in localStorage so a page reload doesn't sign the user out.

const TOKEN_KEY = 'turnip.token'

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null // storage blocked (e.g. private mode): user just signs in again
  }
}

function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // ignore: see getToken
  }
}

// Called when the API says the token is missing/expired (401), so the app
// can return to the sign-in screen. Set by App.
let onUnauthorized: () => void = () => {}

export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken()
  const response = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  })
  if (response.status === 401 && token) {
    setToken(null)
    onUnauthorized()
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const detail = typeof body?.detail === 'string' ? body.detail : response.statusText
    throw new ApiError(response.status, detail)
  }
  return response.json() as Promise<T>
}

type LoginResponse = { access_token: string; token_type: string; user: User }

/** Sign in: stores the token and returns the user. */
export async function login(email: string, password: string): Promise<User> {
  const result = await request<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
  setToken(result.access_token)
  return result.user
}

export function logout() {
  setToken(null)
}

/** The user the stored token belongs to (used to restore a session on reload). */
export function getMe(): Promise<User> {
  return request<User>('/api/auth/me')
}

export function getDeviations(filter: { reporterId?: number } = {}): Promise<Deviation[]> {
  const params = new URLSearchParams()
  if (filter.reporterId !== undefined) params.set('reporter_id', String(filter.reporterId))
  const query = params.toString()
  return request<Deviation[]>(`/api/deviations${query ? `?${query}` : ''}`)
}
