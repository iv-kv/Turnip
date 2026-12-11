import type { ReactNode } from 'react'

type VoiceNoteTranscriptProps = {
  value: string
  onChange: (value: string) => void
  status?: ReactNode
}

export default function VoiceNoteTranscript({
  value,
  onChange,
  status,
}: VoiceNoteTranscriptProps) {
  return (
    <div className="login-field">
      <div className="voice-transcript-heading">
        <label htmlFor="voice-note-transcript">Transcription</label>
        {status}
      </div>

      <textarea
        id="voice-note-transcript"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={2000}
        rows={5}
      />
    </div>
  )
}