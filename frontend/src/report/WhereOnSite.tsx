import { useEffect, useRef, useState } from 'react'
import type { SitePlace } from './location'
import '../ImageFlow.css'

type GpsState = { kind: 'idle' } | { kind: 'locating' } | { kind: 'error'; message: string }

type WhereOnSiteProps = {
  value: SitePlace
  onChange: (value: SitePlace) => void
  /** Places from earlier reports on the same project, offered while typing. */
  suggestions: string[]
  /** The place the analysis suggested: shows "Suggested" while the field still has it. */
  suggestedPlace?: string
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
 * "Where on site (optional)" on Add details: a place in words (with places from earlier
 * reports on the project as suggestions), the GPS position, and a placeholder for
 * pinpointing the place in the BIM model (not built yet).
 */
export default function WhereOnSite({
  value,
  onChange,
  suggestions,
  suggestedPlace,
}: WhereOnSiteProps) {
  const [gps, setGps] = useState<GpsState>({ kind: 'idle' })
  // False after the step closes, so a late GPS answer is ignored.
  const isOpen = useRef(true)
  // The latest value, so a GPS answer doesn't overwrite what was typed meanwhile.
  const latest = useRef(value)
  useEffect(() => {
    latest.current = value
  })

  useEffect(() => {
    isOpen.current = true
    return () => {
      isOpen.current = false
    }
  }, [])

  const hasPosition = value.latitude !== null && value.longitude !== null
  const placeSuggested = Boolean(suggestedPlace) && value.place === suggestedPlace

  function addGpsPosition() {
    if (!('geolocation' in navigator)) {
      setGps({ kind: 'error', message: "This browser can't share its location. Type where on site instead." })
      return
    }
    setGps({ kind: 'locating' })
    navigator.geolocation.getCurrentPosition(
      (found) => {
        if (!isOpen.current) return
        onChange({
          ...latest.current,
          latitude: found.coords.latitude,
          longitude: found.coords.longitude,
          accuracy: Number.isFinite(found.coords.accuracy) ? Math.round(found.coords.accuracy) : null,
        })
        setGps({ kind: 'idle' })
      },
      (failed) => {
        if (!isOpen.current) return
        setGps({ kind: 'error', message: gpsMessage(failed) })
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    )
  }

  return (
    <fieldset className="where-on-site">
      <legend>
        Where on site <span className="field-optional">(optional)</span>
        {placeSuggested && <span className="image-flow-suggested">Suggested</span>}
      </legend>

      <div className="login-field">
        <input
          id="where-on-site-place"
          aria-label="Where on site"
          type="text"
          list="where-on-site-suggestions"
          maxLength={200}
          autoComplete="off"
          placeholder="e.g. Floor 3, stairwell B"
          aria-describedby={suggestions.length > 0 ? 'where-on-site-hint' : undefined}
          value={value.place}
          onChange={(event) => onChange({ ...value, place: event.target.value })}
        />
        <datalist id="where-on-site-suggestions">
          {suggestions.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
        {suggestions.length > 0 && (
          <p id="where-on-site-hint" className="image-flow-hint">
            Pick a place from your earlier reports on this project, or type a new one.
          </p>
        )}
      </div>

      <div className="where-on-site-buttons">
        {/* Placeholder: pinpointing in the BIM model comes later (admins upload the models). */}
        <button
          className="where-on-site-button"
          type="button"
          disabled
          aria-describedby="where-on-site-bim-soon"
        >
          Pinpoint on BIM model
          <span id="where-on-site-bim-soon" className="where-on-site-soon">
            Coming soon
          </span>
        </button>

        {hasPosition ? (
          <p className="where-on-site-added" role="status">
            <span>
              <span aria-hidden="true">📍</span> Position added
              {value.accuracy !== null && ` (±${value.accuracy} m)`}
            </span>
            <button
              className="text-button"
              type="button"
              onClick={() => onChange({ ...value, latitude: null, longitude: null, accuracy: null })}
            >
              Remove
            </button>
          </p>
        ) : (
          <button
            className="where-on-site-button"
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
      </div>

      {gps.kind === 'error' && (
        <p className="image-flow-error" role="alert">
          {gps.message}
        </p>
      )}
    </fieldset>
  )
}