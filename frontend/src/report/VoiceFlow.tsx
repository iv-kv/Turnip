import { useRef, useState } from 'react'
import { analyseText } from '../api'
import { categoryLabel, type CaseCategory } from './categories'
import type { DetailSuggestions } from './details'
import { voiceOwnFields } from './progress'
import { emptyReportDraft, formatOccurredAt, type ReportDraft } from './reportDraft'
import ReportSteps, { type ReportStep } from './ReportSteps'
import {
  applySuggestion,
  detailSuggestionsOf,
  placeholderSuggestion,
  withoutSuggestion,
} from './suggestions'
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
 * steps don't ask for it. After the transcript, the analysis suggests the category,
 * discipline, phase and root cause (the title and source are the user's own).
 * The case is saved with the edited transcript and the optional note, without the audio.
 */
export default function VoiceFlow({ onExit, onFinish }: VoiceFlowProps) {
  const [step, setStep] = useState<Step>('note')
  // Kept while moving between steps, so Back shows what the user already entered.
  const [draft, setDraft] = useState<VoiceNoteDraft | null>(null)
  const [transcript, setTranscript] = useState<SavedTranscript | null>(null)
  // Design deviation by default; suggested by the analysis; can be changed on "Add details".
  const [category, setCategory] = useState<CaseCategory>('design')
  const [categorySuggested, setCategorySuggested] = useState(false)
  const [categoryChosen, setCategoryChosen] = useState(false) // by the user: never replaced
  const [report, setReport] = useState<ReportDraft>(emptyReportDraft)
  // Discipline and phase suggested by the analysis (empty until the transcript is analysed).
  const [detailSuggestions, setDetailSuggestions] = useState<DetailSuggestions>({})
  // The transcript that was analysed last, and a count so only the latest answer is used.
  const analysedText = useRef('')
  const analysisRun = useRef(0)

  /** Asks the backend what the transcript suggests. No match or an error: the placeholder
   * suggestion (TEMPORARY, see suggestions.ts). Suggestions for an earlier version of the
   * transcript are replaced; what the user chose or wrote stays. */
  async function analyse(text: string) {
    if (text === analysedText.current) return // unchanged: keep the suggestions as they are
    analysedText.current = text
    const run = ++analysisRun.current
    const previous = detailSuggestions
    const result = await analyseText(text).catch(() => null)
    if (run !== analysisRun.current) return // the transcript changed again meanwhile

    const suggestion = result ?? placeholderSuggestion
    if (!categoryChosen) {
      setCategory(suggestion.category)
      setCategorySuggested(true)
    }
    setDetailSuggestions(detailSuggestionsOf(suggestion))
    setReport((current) => applySuggestion(withoutSuggestion(current, previous), suggestion))
  }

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
          void analyse(result.transcript)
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
      onCategoryChange={(chosen) => {
        setCategory(chosen)
        setCategoryChosen(true)
        setCategorySuggested(false)
      }}
      categorySuggested={categorySuggested}
      suggestions={detailSuggestions}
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