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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const detail = typeof body?.detail === 'string' ? body.detail : response.statusText
    throw new ApiError(response.status, detail)
  }
  return response.json() as Promise<T>
}

export function login(email: string, password: string): Promise<User> {
  return request<User>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
}

export function getDeviations(filter: { reporterId?: number } = {}): Promise<Deviation[]> {
  const params = new URLSearchParams()
  if (filter.reporterId !== undefined) params.set('reporter_id', String(filter.reporterId))
  const query = params.toString()
  return request<Deviation[]>(`/api/deviations${query ? `?${query}` : ''}`)
}
