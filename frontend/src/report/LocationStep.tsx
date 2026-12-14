import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Deviation } from '../api'
import ProjectPicker from './ProjectPicker'
import { earlierPlaces, type ReportLocation } from './location'
import '../ImageFlow.css'

type Position = { latitude: number; longitude: number; accuracy: number | null }

type GpsState = { kind: 'idle' } | { kind: 'locating' } | { kind: 'error'; message: string }

type LocationStepProps = {
  /** What was chosen before (when coming back to change it). */
  initial: ReportLocation | null
  /** The user's earlier reports: their places are suggested, newest first. */
  earlierReports: Deviation[]
  backLabel: string
  onBack: () => void
  onNext: (location: ReportLocation) => void
  nextLabel?: string
}

function gpsMessage(error: GeolocationPositionError) {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return 'Turnip may not use your location. Allow location access in the browser, or type where on site.'
    case error.TIMEOUT:
      return 'Finding your position took too long. Try again, or type where on site.'
    default:
      return 'Your position could not be found. Try again, or type where on site.'
  }
}

/**
 * First screen of a new report: the project, where on site (typed, or picked from places
 * in earlier reports on the same project) and, optionally, the GPS position.
 * At least a place or a GPS position is needed.
 */
export default function LocationStep({
  initial,
  earlierReports,
  backLabel,
  onBack,
  onNext,
  nextLabel = 'Next',
}: LocationStepProps) {
  // Start from the project of the latest report: usually the one the user is working on.
  const [projectId, setProjectId] = useState<number | null>(
    initial?.projectId ?? earlierReports[0]?.project_id ?? null,
  )
  const [place, setPlace] = useState(initial?.place ?? '')
  const [position, setPosition] = useState<Position | null>(
    initial && initial.latitude !== null && initial.longitude !== null
      ? { latitude: initial.latitude, longitude: initial.longitude, accuracy: initial.accuracy }
      : null,
  )
  const [gps, setGps] = useState<GpsState>({ kind: 'idle' })
  const [error, setError] = useState('')
  const headingRef = useRef<HTMLHeadingElement>(null)
  // False after the screen closes, so a late GPS answer is ignored.
  const isOpen = useRef(true)

  useEffect(() => {
    isOpen.current = true
    headingRef.current?.focus()
    return () => {
      isOpen.current = false
    }
  }, [])

  const suggestions = earlierPlaces(earlierReports, projectId)

  function addGpsPosition() {
    if (!('geolocation' in navigator)) {
      setGps({ kind: 'error', message: "This browser can't share its location. Type where on site instead." })
      return
    }
    setGps({ kind: 'locating' })
    navigator.geolocation.getCurrentPosition(
      (found) => {
        if (!isOpen.current) return
        setPosition({
          latitude: found.coords.latitude,
          longitude: found.coords.longitude,
          accuracy: Number.isFinite(found.coords.accuracy) ? Math.round(found.coords.accuracy) : null,
        })
        setGps({ kind: 'idle' })
        setError('')
      },
      (failed) => {
        if (!isOpen.current) return
        setGps({ kind: 'error', message: gpsMessage(failed) })
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    )
  }

  function handleNext(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // the browser already checked that a project is chosen
    if (projectId === null) return
    if (!place.trim() && !position) {
      setError('Type where on site, or use GPS.')
      return
    }
    onNext({
      projectId,
      place: place.trim(),
      latitude: position?.latitude ?? null,
      longitude: position?.longitude ?? null,
      accuracy: position?.accuracy ?? null,
    })
  }

  return (
    <main className="workspace-main image-flow" aria-labelledby="location-title">
      <button className="text-button login-back" type="button" onClick={onBack}>
        <span aria-hidden="true">←</span> {backLabel}
      </button>

      <h1 id="location-title" ref={headingRef} tabIndex={-1}>
        Where is the deviation?
      </h1>
      <p className="workspace-intro">Choose the project, then type where on site or use GPS.</p>

      <form className="image-flow-form" onSubmit={handleNext}>
        <ProjectPicker id="location-project" value={projectId} onChange={setProjectId} />

        <div className="login-field">
          <label htmlFor="location-place">Where on site</label>
          <input
            id="location-place"
            type="text"
            list="location-place-suggestions"
            maxLength={200}
            autoComplete="off"
            placeholder="For example Floor 3, stairwell B"
            aria-describedby="location-place-hint"
            value={place}
            onChange={(event) => {
              setPlace(event.target.value)
              setError('')
            }}
          />
          <datalist id="location-place-suggestions">
            {suggestions.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
          <p id="location-place-hint" className="image-flow-hint">
            {suggestions.length > 0
              ? 'Pick a place from your earlier reports on this project, or type a new one.'
              : 'For example a floor, room, axis or stairwell.'}
          </p>
        </div>

        <div className="location-gps">
          {position ? (
            <p className="location-gps-added" role="status">
              <span>
                <span aria-hidden="true">📍</span> Position added
                {position.accuracy !== null && ` (±${position.accuracy} m)`}
              </span>
              <button className="text-button" type="button" onClick={() => setPosition(null)}>
                Remove
              </button>
            </p>
          ) : (
            <button
              className="location-gps-button"
              type="button"
              disabled={gps.kind === 'locating'}
              onClick={addGpsPosition}
            >
              {gps.kind === 'locating' ? (
                'Finding your position…'
              ) : (
                <>
                  <span aria-hidden="true">📍</span> Use GPS
                </>
              )}
            </button>
          )}
          {gps.kind === 'error' && (
            <p className="image-flow-error" role="alert">
              {gps.message}
            </p>
          )}
        </div>

        {error && (
          <p className="image-flow-error" role="alert">
            {error}
          </p>
        )}

        <button
          className="primary-button image-flow-next"
          type="submit"
          disabled={gps.kind === 'locating'}
        >
          {nextLabel}
        </button>
      </form>
    </main>
  )
}
