import { useState } from 'react'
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

/** The voice note on "New case": instructions and recorder, then the editable transcript. */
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
  const [isRecorderBusy, setIsRecorderBusy] = useState(false)
  // Show the instructions before the first recording, and again while recording a new one.
  const showInstructions = !recording || isRecorderBusy

  return (
    <div className="voice-report new-case-voice">
      <div className={showInstructions ? 'new-case-voice-start' : undefined}>
        {showInstructions && (
          <div className="voice-instructions">
            <p>
              <strong>Press the button to start recording</strong>
            </p>
            <p className="voice-instructions-lead">You could mention:</p>
            <ul>
              <li>What happened or what is wrong</li>
              <li>Where on site (building, floor, room or axis)</li>
              <li>What is affected (element, material or drawing)</li>
              <li>Whether anyone is at risk, and how urgent it is</li>
              <li>What you have done so far</li>
            </ul>
          </div>
        )}

        <VoiceRecorder
          variant="circle"
          recording={recording}
          showIdleHints={false}
          onBusyChange={(busy) => {
            setIsRecorderBusy(busy)
            onBusyChange(busy)
          }}
          onRecordingChange={(clip) => onRecordingChange(clip)}
        />
      </div>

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