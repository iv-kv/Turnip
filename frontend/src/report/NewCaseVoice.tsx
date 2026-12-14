import VoiceNoteTranscript from '../VoiceNoteTranscript'
import VoiceRecorder from '../VoiceRecorder'
import '../ManualReport.css'
import './VoiceReport.css'
import '../ImageFlow.css'

type NewCaseVoiceProps = {
  recording: Blob | null
  transcript: string
  isTranscribing: boolean
  transcriptionFailed: boolean
  /** True when a new transcription arrived but the user's edited text was kept. */
  keptEditedTranscript: boolean
  onRecordingChange: (recording: Blob | null) => void
  onBusyChange: (busy: boolean) => void
  onTranscriptChange: (transcript: string) => void
  onRetry: () => void
}

/** The voice note on "New case": recorder, then the editable transcript. */
export default function NewCaseVoice({
  recording,
  transcript,
  isTranscribing,
  transcriptionFailed,
  keptEditedTranscript,
  onRecordingChange,
  onBusyChange,
  onTranscriptChange,
  onRetry,
}: NewCaseVoiceProps) {
  return (
    <div className="voice-report new-case-voice">
      <VoiceRecorder
        variant="circle"
        recording={recording}
        onBusyChange={onBusyChange}
        onRecordingChange={(clip) => onRecordingChange(clip)}
      />

      {(recording || transcript) && (
        <div className="voice-transcript-editor">
          <VoiceNoteTranscript
            value={transcript}
            onChange={onTranscriptChange}
            status={
              <span role="status">
                {isTranscribing && (
                  <span className="voice-transcript-status">
                    <span className="voice-transcript-spinner" aria-hidden="true" />
                    <span>Transcribing… This can take up to a minute.</span>
                  </span>
                )}
              </span>
            }
          />
          {keptEditedTranscript && <p role="status">Your edited transcript was kept.</p>}
        </div>
      )}

      {transcriptionFailed && recording && (
        <>
          <p role="alert">Could not transcribe the recording. Try again or type the text above.</p>
          <button className="text-button" type="button" onClick={onRetry}>
            Try again
          </button>
        </>
      )}
    </div>
  )
}
