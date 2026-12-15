// Small helpers for calling the Turnip API.
// All URLs start with /api — Vite forwards them to the backend (see vite.config.ts).

import type {
  ActionStatus,
  CauseCategory,
  DesignPhase,
  Discipline,
  RiskLevel,
} from './report/options'
import type { CaseCategory } from './report/categories'
import type { ReportSource } from './report/sources'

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
  additional_note?: string | null
  location: string | null // where on site, as text (GPS is latitude/longitude)
  latitude: number | null
  longitude: number | null
  project_id: number
  reporter_id: number
  created_at: string
  attachments: Attachment[]

  // Desktop register. Legacy reports have no case number and null in the rest.
  case_number: string | null
  status: CaseStatus
  source: ReportSource | null
  category: CaseCategory | null
  involved: string | null // who or what is involved, for categories other than design
  occurred_at: string | null
  discipline: Discipline | null
  phase: DesignPhase | null
  probability: RiskLevel | null
  consequence: RiskLevel | null
  regulation: string | null
  cause_category: CauseCategory | null
  cause_note: string | null
  solution: string | null
  case_officer: Person | null
  actions: DeviationAction[]
}

/** Where a case is in its lifecycle. */
export type CaseStatus = 'unresolved' | 'assigned' | 'fixed' | 'closed'

export type DeviationAction = {
  id: number
  description: string
  owner: Person | null
  deadline: string | null // "YYYY-MM-DD"
  status: ActionStatus
}

export type CreateDeviationInput = {
  title: string
  project_id: number
  description?: string
  additional_note?: string
  location?: string
  latitude?: number
  longitude?: number

  // Desktop register: the backend sets the case number and status.
  source?: ReportSource
  category?: CaseCategory
  involved?: string
  occurred_at?: string // ISO 8601 with timezone
  discipline?: Discipline
  phase?: DesignPhase
  probability?: RiskLevel
  consequence?: RiskLevel
  regulation?: string
  cause_category?: CauseCategory
  cause_note?: string
  solution?: string
  case_officer_id?: number
  actions?: {
    description: string
    owner_id: number | null
    deadline: string | null
    status: ActionStatus
  }[]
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
// can't read it; the browser sends it on same-origin /api requests.

let onUnauthorized: () => void = () => {}

export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler
}

// A 401 from these endpoints can mean wrong credentials or no active session.
const NO_SESSION_EXPECTED = ['/api/auth/login', '/api/auth/me']

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)

  if (typeof init?.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(path, {
    ...init,
    headers,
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

/** Cases, newest first. Without a filter: an admin gets every case, an engineer the ones
 * they reported or are case officer for. */
export function getDeviations(
  filter: { reporterId?: number; caseOfficerId?: number } = {},
): Promise<Deviation[]> {
  const params = new URLSearchParams()

  if (filter.reporterId !== undefined) {
    params.set('reporter_id', String(filter.reporterId))
  }
  if (filter.caseOfficerId !== undefined) {
    params.set('case_officer_id', String(filter.caseOfficerId))
  }

  const query = params.toString()
  return request<Deviation[]>(`/api/deviations${query ? `?${query}` : ''}`)
}

export function createDeviation(input: CreateDeviationInput): Promise<Deviation> {
  return request<Deviation>('/api/deviations', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

/** What PATCH /api/deviations/{id} may change. Leave a field out to keep it;
 * an empty solution removes it. case_officer_id is for admins only (null: nobody). */
export type UpdateDeviationInput = {
  solution?: string
  status?: CaseStatus
  case_officer_id?: number | null
}

/** Changes a case. Allowed for its reporter, its case officer and admins
 * (only admins may change the case officer). */
export function updateDeviation(id: number, input: UpdateDeviationInput): Promise<Deviation> {
  return request<Deviation>(`/api/deviations/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function uploadDeviationAttachment(
  deviationId: number,
  file: Blob,
  filename: string,
): Promise<Attachment> {
  const form = new FormData()
  form.append('file', file, filename)

  return request<Attachment>(`/api/deviations/${deviationId}/attachments`, {
    method: 'POST',
    body: form,
  })
}

export function transcribeVoiceNote(
  file: Blob,
  filename: string,
): Promise<{ text: string }> {
  const form = new FormData()
  form.append('file', file, filename)

  return request<{ text: string }>('/api/transcriptions', {
    method: 'POST',
    body: form,
  })
}

// --- Analysis of a new case's image or voice note ---

/** A past case from the knowledge bank that looks like the new one. */
export type SimilarCase = {
  case_number: string
  title: string
}

/** What the analysis suggests for a new case. The user sees each value as "Suggested".
 * TEMPORARY: the backend only recognises the demo cases for now (routers/analysis.py). */
export type Suggestion = {
  title: string
  category: CaseCategory
  source: ReportSource | null
  discipline: Discipline | null
  phase: DesignPhase | null
  probability: RiskLevel | null
  consequence: RiskLevel | null
  regulation: string | null
  /** Where on site, in words. Optional, so older backends without it still fit. */
  location?: string | null
  cause: string | null
  solution: string | null
  similar_cases: SimilarCase[]
}

/** Suggestions for a new case from its image, or null when nothing is recognised. */
export function analyseImage(file: Blob, filename: string): Promise<Suggestion | null> {
  const form = new FormData()
  form.append('file', file, filename)

  return request<Suggestion | null>('/api/analysis/image', {
    method: 'POST',
    body: form,
  })
}

/** Suggestions for a new case from what the reporter said (e.g. the voice note
 * transcript), or null when nothing is recognised. */
export function analyseText(text: string): Promise<Suggestion | null> {
  return request<Suggestion | null>('/api/analysis/text', {
    method: 'POST',
    body: JSON.stringify({ text }),
  })
}

export type Project = {
  id: number
  name: string
  created_at: string
}

export function getProjects(): Promise<Project[]> {
  return request<Project[]>('/api/projects')
}

/** A colleague who can be case officer or action owner (no email). */
export type Person = {
  id: number
  name: string
}

/** Everyone in the company, sorted by name. Any signed-in user may call it. */
export function getPeople(): Promise<Person[]> {
  return request<Person[]>('/api/people')
}

// --- QR spots ---

/** A fixed place on a project site with a QR code on it. */
export type SiteSpot = {
  id: number
  label: string
  latitude: number | null
  longitude: number | null
  project: Project
}

/** Looks up a scanned QR code. Throws ApiError 404 for an unknown code. */
export function getSiteSpot(code: string): Promise<SiteSpot> {
  return request<SiteSpot>(`/api/site-spots/${encodeURIComponent(code)}`)
}
