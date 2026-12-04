import type { IScannerControls } from '@zxing/browser'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ApiError, getSiteSpot, type SiteSpot } from './api'
import { spotCodeFromQr } from './scanLink'
import './QrScanner.css'

type QrScannerProps = {
  onBack: () => void
  onSpot: (spot: SiteSpot) => void
}

type Status = 'starting' | 'scanning' | 'checking'

// Pause between two decode attempts on camera frames.
const scanIntervalMs = 150
// 720p: sharper than the 640×480 browsers often default to, while each frame
// still decodes quickly (ZXing reads the whole frame).
const videoConstraints: MediaTrackConstraints = {
  facingMode: { ideal: 'environment' },
  width: { ideal: 1280 },
  height: { ideal: 720 },
}
// A code that was rejected is ignored this long, so a wrong QR held in front
// of the camera doesn't send a request on every frame.
const rejectCooldownMs = 3000

function cameraErrorMessage(error: unknown): string {
  if (!(error instanceof DOMException)) {
    // Not a camera error: the scanner code itself failed to load.
    return 'The QR scanner could not be loaded. Check your connection and try again.'
  }

  switch (error.name) {
    case 'NotAllowedError':
      return 'Camera access was blocked. Allow the camera for this site in your browser, then try again.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No camera was found on this device.'
    case 'NotReadableError':
      return 'The camera is in use by another app. Close it and try again.'
    default:
      return 'The camera could not be started. Try again.'
  }
}

export default function QrScanner({ onBack, onSpot }: QrScannerProps) {
  const [status, setStatus] = useState<Status>('starting')
  const [cameraError, setCameraError] = useState('')
  const [message, setMessage] = useState('')
  const [attempt, setAttempt] = useState(0)
  // The resolution the camera actually gave, shown in development to debug scanning.
  const [cameraSize, setCameraSize] = useState('')

  const video = useRef<HTMLVideoElement>(null)
  const checking = useRef(false)
  const rejected = useRef({ text: '', at: 0 })
  const mounted = useRef(true)

  // Camera access needs a secure page: HTTPS, or http://localhost.
  const cameraSupported = Boolean(navigator.mediaDevices?.getUserMedia)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  function reject(text: string, reason: string) {
    rejected.current = { text, at: Date.now() }
    setMessage(reason)
  }

  const handleDecoded = useEffectEvent((text: string) => {
    if (checking.current) return
    if (text === rejected.current.text && Date.now() - rejected.current.at < rejectCooldownMs) {
      return
    }

    const code = spotCodeFromQr(text)
    if (!code) {
      reject(text, 'This is not a Turnip QR code.')
      return
    }

    checking.current = true
    setStatus('checking')
    setMessage('')

    getSiteSpot(code)
      .then((spot) => {
        if (mounted.current) onSpot(spot)
      })
      .catch((error) => {
        reject(
          text,
          error instanceof ApiError && error.status === 404
            ? 'This QR code is not registered in Turnip.'
            : 'Could not check the QR code. Check your connection and try again.',
        )
      })
      .finally(() => {
        checking.current = false
        setStatus('scanning')
      })
  })

  useEffect(() => {
    if (!cameraSupported) return

    let active = true
    let stream: MediaStream | null = null
    let controls: IScannerControls | null = null

    // ZXing (the decoder used by the Events app, proven on real webcams) is
    // loaded only when the scanner opens, so it isn't in the first page load.
    Promise.all([import('@zxing/browser'), import('@zxing/library')])
      .then(async ([{ BrowserQRCodeReader }, { DecodeHintType }]) => {
        const media = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        })

        // Left the screen while the camera was starting: turn it off again.
        if (!active || !video.current) {
          media.getTracks().forEach((track) => track.stop())
          return
        }
        stream = media

        // TRY_HARDER: slower, but finds small or blurry codes more often.
        const hints = new Map([[DecodeHintType.TRY_HARDER, true]])
        const reader = new BrowserQRCodeReader(hints, {
          delayBetweenScanAttempts: scanIntervalMs,
        })
        const started = await reader.decodeFromStream(media, video.current, (result) => {
          if (result) handleDecoded(result.getText())
        })

        if (!active) {
          started.stop()
          return
        }
        controls = started
        setCameraSize(`${video.current.videoWidth}×${video.current.videoHeight}`)
        setStatus('scanning')
      })
      .catch((error) => {
        stream?.getTracks().forEach((track) => track.stop())
        if (active) setCameraError(cameraErrorMessage(error))
      })

    return () => {
      active = false
      controls?.stop()
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [cameraSupported, attempt])

  const error = !cameraSupported
    ? 'The camera is not available here. Open Turnip over HTTPS (or on localhost) in a browser with camera support.'
    : cameraError

  return (
    <main className="workspace-main qr-scanner" aria-labelledby="qr-scanner-title">
      <button className="text-button login-back" type="button" onClick={onBack}>
        <span aria-hidden="true">←</span> Back
      </button>

      <h1 id="qr-scanner-title">Scan QR code</h1>
      <p className="workspace-intro">
        Point the camera at the Turnip QR code where the deviation is.
      </p>

      {error ? (
        <div className="qr-scanner-error">
          <p role="alert">{error}</p>
          {cameraSupported && (
            <button
              className="primary-button"
              type="button"
              onClick={() => {
                setCameraError('')
                setStatus('starting')
                setAttempt((current) => current + 1)
              }}
            >
              Try again
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="qr-scanner-view">
            <video ref={video} muted playsInline aria-label="Camera preview" />
            <span className="qr-scanner-frame" aria-hidden="true" />
          </div>

          <p className="qr-scanner-status" role="status">
            {status === 'starting'
              ? 'Starting camera…'
              : status === 'checking'
                ? 'Checking QR code…'
                : message || 'Looking for a QR code…'}
          </p>
          {import.meta.env.DEV && cameraSize && (
            <p className="qr-scanner-debug">Camera: {cameraSize}</p>
          )}
        </>
      )}
    </main>
  )
}
