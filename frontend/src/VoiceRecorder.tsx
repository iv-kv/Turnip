import { useEffect, useRef, useState } from 'react'

type VoiceRecorderProps = {
  recording: Blob | null
  onRecordingChange: (recording: Blob | null) => void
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
}: VoiceRecorderProps) {
  const [phase, setPhase] = useState<'idle' | 'starting' | 'recording' | 'stopping'>('idle')
  const [error, setError] = useState('')
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const activeAttempt = useRef<AbortController | null>(null)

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

    const attempt = new AbortController()
    activeAttempt.current = attempt
    setPhase('starting')

    function releaseMicrophone() {
      attempt.abort()
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      recorderRef.current = null
      activeAttempt.current = null
      setPhase('idle')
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
          onRecordingChange(note)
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

  return (
    <div className="manual-report-voice">
      <p aria-live="polite">
        {phase === 'starting' && 'Waiting for microphone access…'}
        {phase === 'recording' && 'Recording…'}
        {phase === 'stopping' && 'Preparing your recording…'}
        {phase === 'idle' && (recording ? 'Listen to your voice note.' : 'Say what happened and where.')}
      </p>

      {phase === 'idle' && recording && <VoicePlayback recording={recording} />}

      {phase === 'recording' ? (
        <button
          className="primary-button"
          type="button"
          onClick={() => {
            setPhase('stopping')
            recorderRef.current?.stop()
          }}
        >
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