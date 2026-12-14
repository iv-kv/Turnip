import type { Deviation } from '../api'

/** Where the deviation is. Chosen on the first screen of a new report. */
export type ReportLocation = {
  projectId: number
  /** Where on site, in words, e.g. "Floor 3, stairwell B". Empty when only GPS is used. */
  place: string
  latitude: number | null
  longitude: number | null
  /** How precise the GPS position is, in metres. */
  accuracy: number | null
}

// How many earlier places to suggest.
const maxSuggestions = 20

/** Places from earlier reports on this project, newest first, without duplicates. */
export function earlierPlaces(reports: Deviation[], projectId: number | null): string[] {
  if (projectId === null) return []
  const places = new Map<string, string>() // lower case → as written
  for (const report of reports) {
    const place = report.location?.trim()
    if (report.project_id !== projectId || !place) continue
    const key = place.toLowerCase()
    if (!places.has(key)) places.set(key, place)
    if (places.size >= maxSuggestions) break
  }
  return [...places.values()]
}

export function hasPosition(location: ReportLocation) {
  return location.latitude !== null && location.longitude !== null
}

/** "GPS ±15 m", or "" without a position. */
export function describePosition(location: ReportLocation) {
  if (!hasPosition(location)) return ''
  return location.accuracy !== null ? `GPS ±${location.accuracy} m` : 'GPS'
}
