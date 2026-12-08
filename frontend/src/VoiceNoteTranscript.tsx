type VoiceNoteTranscriptProps = {
  value: string
  onChange: (value: string) => void
}

export default function VoiceNoteTranscript({
  value,
  onChange,
}: VoiceNoteTranscriptProps) {
  return (
    <div className="login-field">
      <label htmlFor="voice-note-transcript">Transcription</label>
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