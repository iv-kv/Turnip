import { useEffect, useRef, useState } from 'react'

type VoiceRecorderProps = {
  recording: Blob | null
  variant?: 'default' | 'circle'
  /** Show "Say what happened and where." and "Press to start" before recording. */
  showIdleHints?: boolean
  onBusyChange?: (busy: boolean) => void
  onRecordingChange: (recording: Blob | null, reachedLimit?: boolean) => void
}

// Plays a recorded Blob. The temporary object URL is set straight on the
// <audio> element and freed again when the recording changes or the player unmounts.
function VoicePlayback({ recording }: { recording: Blob }) {
  const audioRef = useRef<HTMLAudioElement>(null)

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    const url = URL.createObjectURL(recording)
    audio.src = url
    return () => {
      audio.removeAttribute('src')
      URL.revokeObjectURL(url)
    }
  }, [recording])

  return <audio ref={audioRef} controls aria-label="Play your voice note" />
}

export default function VoiceRecorder({
  recording,
  onRecordingChange,
  variant = 'default',
  showIdleHints = true,
  onBusyChange,
}: VoiceRecorderProps) {
  const [phase, setPhase] = useState<'idle' | 'starting' | 'recording' | 'stopping'>('idle')
  const [error, setError] = useState('')
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const activeAttempt = useRef<AbortController | null>(null)
  const reachedLimit = useRef(false)

  useEffect(() => {
    return () => {
      activeAttempt.current?.abort()
      const recorder = recorderRef.current
      if (recorder && recorder.state !== 'inactive') recorder.stop()
      streamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  async function startRecording() {
    if (activeAttempt.current) return

    setError('')
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Recording is unavailable here. You can write a description instead.')
      return
    }

    reachedLimit.current = false
    const attempt = new AbortController()
    activeAttempt.current = attempt
    setPhase('starting')
    onBusyChange?.(true)

    function releaseMicrophone() {
      attempt.abort()
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      recorderRef.current = null
      activeAttempt.current = null
      setPhase('idle')
      onBusyChange?.(false)
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (attempt.signal.aborted) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      streamRef.current = stream
      const recorder = new MediaRecorder(stream)
      recorderRef.current = recorder
      const chunks: Blob[] = []

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data)
      }

      recorder.onstop = () => {
        if (attempt.signal.aborted) return

        const note = new Blob(chunks, { type: recorder.mimeType })
        releaseMicrophone()
        if (note.size > 0) {
          onRecordingChange(note, reachedLimit.current)
        } else {
          setError('No audio was captured. Try recording again.')
        }
      }

      recorder.onerror = () => {
        if (attempt.signal.aborted) return
        releaseMicrophone()
        setError('The recording stopped unexpectedly. Try again.')
      }

      recorder.start()
      setElapsedSeconds(0)
      setPhase('recording')
    } catch (cause) {
      if (attempt.signal.aborted) return
      releaseMicrophone()
      setError(
        cause instanceof DOMException && cause.name === 'NotAllowedError'
          ? 'Allow microphone access in your browser and try again.'
          : 'Could not start recording. Check your microphone and try again.',
      )
    }
  }

  useEffect(() => {
    if (variant !== 'circle' || phase !== 'recording') return

    const startedAt = performance.now()
    const timer = window.setInterval(() => {
      const seconds = Math.floor((performance.now() - startedAt) / 1000)
      setElapsedSeconds(Math.min(seconds, 120))

      if (seconds >= 120) {
        window.clearInterval(timer)
        const recorder = recorderRef.current
        if (recorder?.state === 'recording') {
          reachedLimit.current = true
          setPhase('stopping')
          recorder.stop()
        }
      }
    }, 250)

    return () => window.clearInterval(timer)
  }, [phase, variant])

  const isRecording = phase === 'recording'
  const showCircle = variant === 'circle' && (isRecording || !recording)
  const elapsed = `${Math.floor(elapsedSeconds / 60)}:${String(elapsedSeconds % 60).padStart(2, '0')}`
  function stopRecording() {
    setPhase('stopping')
    recorderRef.current?.stop()
  }

  return (
    <div className="manual-report-voice">
      <p aria-live="polite">
        {phase === 'starting' && 'Waiting for microphone access…'}
        {phase === 'recording' && 'Recording…'}
        {phase === 'stopping' && 'Preparing your recording…'}
        {phase === 'idle' &&
          (recording ? 'Listen to your voice note.' : showIdleHints && 'Say what happened and where.')}
      </p>

      {phase === 'idle' && recording && <VoicePlayback recording={recording} />}

      {showCircle ? (
        <div className="voice-record-control">
          <button
            className={`voice-record-button${isRecording ? ' is-recording' : ''}`}
            type="button"
            aria-label={isRecording ? 'Stop recording' : 'Start recording'}
            disabled={phase !== 'idle' && !isRecording}
            onClick={isRecording ? stopRecording : startRecording}
          >
            {isRecording ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                <rect x="9" y="3" width="6" height="12" rx="3" />
                <path d="M6 11a6 6 0 0 0 12 0M12 17v4" />
              </svg>
            )}
          </button>
          {phase === 'idle' && showIdleHints && <span>Press to start</span>}
          {isRecording && <span>Stop recording · {elapsed}</span>}
        </div>
      ) : isRecording ? (
        <button className="primary-button" type="button" onClick={stopRecording}>
          Stop recording
        </button>
      ) : (
        <button
          className="primary-button"
          type="button"
          disabled={phase !== 'idle'}
          onClick={startRecording}
        >
          {recording ? 'Record again' : 'Start recording'}
        </button>
      )}

      {phase === 'idle' && recording && (
        <button
          className="text-button"
          type="button"
          onClick={() => {
            setError('')
            onRecordingChange(null)
          }}
        >
          Remove recording
        </button>
      )}

      {error && <p role="alert">{error}</p>}
    </div>
  )
}
