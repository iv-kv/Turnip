import { useState } from 'react'
import { categoryLabel, type CaseCategory } from './categories'
import { voiceOwnFields } from './progress'
import { emptyReportDraft, formatOccurredAt, type ReportDraft } from './reportDraft'
import ReportSteps, { type ReportStep } from './ReportSteps'
import VoiceNoteStep, { type VoiceNoteDraft } from './VoiceNoteStep'
import VoiceTranscriptStep, { type VoiceTranscriptResult } from './VoiceTranscriptStep'
import '../ImageFlow.css'

type VoiceFlowProps = {
  /** Back from the first step: nothing is kept. */
  onExit: () => void
  /** "Back to home" on the confirmation screen. */
  onFinish: () => void
}

/** The voice flow's own steps, then the steps shared with the image flow. */
type Step = 'note' | 'transcript' | ReportStep

/** Voice note 2 text, kept together with the recording it belongs to. */
type SavedTranscript = VoiceTranscriptResult & { recording: Blob }

// How much of a long transcript to show in the review summary.
const reviewTranscriptLength = 200

/**
 * Logging a case from a voice note. Only the first two steps are the voice flow's own:
 * Voice note 1 (project, source, title, time, recording) and Voice note 2 (transcript).
 * Everything after it (details, review and send, confirmation) is the shared ReportSteps,
 * the same as in the image flow. The category is asked on "Add details", since the voice
 * steps don't ask for it.
 * The case is saved with the edited transcript and the optional note, without the audio.
 */
export default function VoiceFlow({ onExit, onFinish }: VoiceFlowProps) {
  const [step, setStep] = useState<Step>('note')
  // Kept while moving between steps, so Back shows what the user already entered.
  const [draft, setDraft] = useState<VoiceNoteDraft | null>(null)
  const [transcript, setTranscript] = useState<SavedTranscript | null>(null)
  // Design deviation by default; can be changed on "Add details".
  const [category, setCategory] = useState<CaseCategory>('design')
  const [report, setReport] = useState<ReportDraft>(emptyReportDraft)

  if (step === 'note' || !draft) {
    return (
      <VoiceNoteStep
        initialDraft={draft}
        onBack={onExit}
        onNext={(next) => {
          setDraft(next)
          // A new recording needs a new transcript.
          if (transcript && transcript.recording !== next.recording) {
            setTranscript({
              recording: next.recording,
              transcript: '',
              additionalNote: transcript.additionalNote,
            })
          }
          setStep('transcript')
        }}
      />
    )
  }

  if (step === 'transcript' || !transcript) {
    return (
      <VoiceTranscriptStep
        draft={draft}
        saved={transcript}
        onBack={(current) => {
          setTranscript({ ...current, recording: draft.recording })
          setStep('note')
        }}
        onNext={(result) => {
          setTranscript({ ...result, recording: draft.recording })
          setStep('details')
        }}
      />
    )
  }

  const text = transcript.transcript.trim()
  const shortTranscript =
    text.length > reviewTranscriptLength ? `${text.slice(0, reviewTranscriptLength)}…` : text

  return (
    <ReportSteps
      step={step}
      onStepChange={setStep}
      onBackFromDetails={() => setStep('transcript')}
      draft={report}
      onDraftChange={setReport}
      category={category}
      onCategoryChange={setCategory}
      fields={{
        projectId: draft.projectId,
        title: draft.title,
        occurredAt: draft.occurredAt,
        source: draft.source,
        description: transcript.transcript,
        notes: [transcript.additionalNote],
      }}
      uploads={[]}
      reviewStart={
        <dl className="image-flow-review-list">
          <dt>Category</dt>
          <dd>{categoryLabel(category)}</dd>
          <dt>Title</dt>
          <dd>{draft.title}</dd>
          <dt>Date and time</dt>
          <dd>{formatOccurredAt(draft.occurredAt)}</dd>
          {shortTranscript && (
            <>
              <dt>Transcript</dt>
              <dd>{shortTranscript}</dd>
            </>
          )}
        </dl>
      }
      onEditStart={() => setStep('transcript')}
      editStartLabel="Edit the transcript"
      ownFilled={voiceOwnFields}
      ownTotal={voiceOwnFields}
      ownSteps={2}
      onFinish={onFinish}
    />
  )
}