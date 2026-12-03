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

export type AttachmentKind = 'photo' | 'audio'

/** A photo or voice note on a deviation. Use `url` as `<img src>` / `<audio src>`. */
export type Attachment = {
  id: number
  deviation_id: number
  kind: AttachmentKind
  content_type: string
  size_bytes: number
  created_at: string
  url: string
}

export type Deviation = {
  id: number
  title: string
  description: string | null
  location: string | null // where on site, as text (GPS is latitude/longitude)
  latitude: number | null
  longitude: number | null
  project_id: number
  reporter_id: number
  created_at: string
  attachments: Attachment[]
}

/** Thrown when the API answers with an error status (4xx/5xx). */
export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// --- Session ---
// The login token lives in an HttpOnly cookie set by the backend. JavaScript
// can't read it (so injected scripts can't steal it); the browser sends it
// automatically on every /api request, since the API is on the same origin.

// Called when the API says the session is missing/expired (401), so the app
// can return to the sign-in screen. Set by App.
let onUnauthorized: () => void = () => {}

export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler
}

// These answer 401 as a normal result (wrong password / not signed in yet),
// not as "your session expired".
const NO_SESSION_EXPECTED = ['/api/auth/login', '/api/auth/me']

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (response.status === 401 && !NO_SESSION_EXPECTED.includes(path)) {
    onUnauthorized()
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const detail = typeof body?.detail === 'string' ? body.detail : response.statusText
    throw new ApiError(response.status, detail)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

/** Sign in: the backend sets the session cookie. Returns the user. */
export function login(email: string, password: string): Promise<User> {
  return request<User>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
}

/** Sign out: the backend removes the session cookie. */
export function logout(): Promise<void> {
  return request<void>('/api/auth/logout', { method: 'POST' })
}

/** The signed-in user, if the browser has a valid session cookie (401 if not). */
export function getMe(): Promise<User> {
  return request<User>('/api/auth/me')
}

export function getDeviations(filter: { reporterId?: number } = {}): Promise<Deviation[]> {
  const params = new URLSearchParams()
  if (filter.reporterId !== undefined) params.set('reporter_id', String(filter.reporterId))
  const query = params.toString()
  return request<Deviation[]>(`/api/deviations${query ? `?${query}` : ''}`)
}

export type Project = {
  id: number
  name: string
  created_at: string
}

export function getProjects(): Promise<Project[]> {
  return request<Project[]>('/api/projects')
}