import type { Deviation } from '../api'

/** Where on site the deviation is: asked on "Add details", all optional. */
export type SitePlace = {
  /** In words, e.g. "Floor 3, stairwell B". */
  place: string
  latitude: number | null
  longitude: number | null
  /** How precise the GPS position is, in metres. */
  accuracy: number | null
}

export const emptySitePlace: SitePlace = {
  place: '',
  latitude: null,
  longitude: null,
  accuracy: null,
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

/** "GPS ±15 m", or "" without a position. */
export function describePosition(site: SitePlace) {
  if (site.latitude === null || site.longitude === null) return ''
  return site.accuracy !== null ? `GPS ±${site.accuracy} m` : 'GPS'
}
