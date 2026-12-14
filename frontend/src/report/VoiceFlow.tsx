import { useRef, useState } from 'react'
import { analyseText, type Deviation } from '../api'
import { categoryLabel } from './categories'
import type { DetailSuggestions } from './details'
import type { ReportLocation } from './location'
import LocationStep from './LocationStep'
import { LocationReviewRows } from './LocationSummary'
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
import '../ImageFlow.css'

type VoiceFlowProps = {
  /** Project and place chosen on the location screen. Can be changed from the first step. */
  location: ReportLocation
  /** The user's earlier reports, for place suggestions when changing the location. */
  earlierReports: Deviation[]
  /** Back from the first step: nothing is kept. */
  onExit: () => void
  /** "Back to home" on the confirmation screen. */
  onFinish: () => void
}

/** The voice flow's own steps, then the steps shared with the image flow. */
type Step = 'note' | ReportStep

// How much of a long transcript to show in the review summary.
const reviewTranscriptLength = 200

/**
 * Logging a case from a voice note. The first step collects the recording,
 * editable transcript, optional note, category, title and time. The project and place
 * come from the location screen before it.
 * Everything after it (details, review and send, confirmation) is the shared ReportSteps,
 * the same as in the image flow. After transcription, analysis suggests discipline,
 * phase and root cause. The category and title come from the first step.
 * The case is saved with the edited transcript and the optional note, without the audio.
 */
export default function VoiceFlow({ location, earlierReports, onExit, onFinish }: VoiceFlowProps) {
  const [step, setStep] = useState<Step>('note')
  // Project and place: from the location screen, changeable here without losing the rest.
  const [reportLocation, setReportLocation] = useState(location)
  const [isEditingLocation, setIsEditingLocation] = useState(false)
  // Kept while moving between steps, so Back shows what the user already entered.
  const [draft, setDraft] = useState<VoiceNoteDraft | null>(null)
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
    setDetailSuggestions(detailSuggestionsOf(suggestion))
    setReport((current) => applySuggestion(withoutSuggestion(current, previous), suggestion))
  }

  if (step === 'note' || !draft) {
    return (
      <>
        {isEditingLocation && (
          <LocationStep
            initial={reportLocation}
            earlierReports={earlierReports}
            backLabel="Back"
            onBack={() => setIsEditingLocation(false)}
            onNext={(next) => {
              setReportLocation(next)
              setIsEditingLocation(false)
            }}
            nextLabel="Save location"
          />
        )}
        {/* Hidden, not removed, while the location is changed: the recording and text stay. */}
        <div className="location-keep" hidden={isEditingLocation}>
          <VoiceNoteStep
            initialDraft={draft}
            location={reportLocation}
            onChangeLocation={() => setIsEditingLocation(true)}
            onBack={onExit}
            onNext={(next) => {
              setDraft(next)
              setStep('details')
              void analyse(next.transcript)
            }}
          />
        </div>
      </>
    )
  }

  const text = draft.transcript.trim()
  const shortTranscript =
    text.length > reviewTranscriptLength ? `${text.slice(0, reviewTranscriptLength)}…` : text

  return (
    <ReportSteps
      step={step}
      onStepChange={setStep}
      onBackFromDetails={() => setStep('note')}
      draft={report}
      onDraftChange={setReport}
      category={draft.category}
      suggestions={detailSuggestions}
      fields={{
        projectId: reportLocation.projectId,
        title: draft.title,
        occurredAt: draft.occurredAt,
        location: reportLocation.place,
        latitude: reportLocation.latitude,
        longitude: reportLocation.longitude,
        description: draft.transcript,
        notes: [draft.additionalNote],
      }}
      uploads={[]}
      reviewStart={
        <dl className="image-flow-review-list">
          <dt>Category</dt>
          <dd>{categoryLabel(draft.category)}</dd>
          <dt>Title</dt>
          <dd>{draft.title}</dd>
          <dt>Date and time</dt>
          <dd>{formatOccurredAt(draft.occurredAt)}</dd>
          <LocationReviewRows location={reportLocation} />
          {shortTranscript && (
            <>
              <dt>Transcript</dt>
              <dd>{shortTranscript}</dd>
            </>
          )}
        </dl>
      }
      onEditStart={() => setStep('note')}
      editStartLabel="Edit voice note and report details"
      ownFilled={voiceOwnFields}
      ownTotal={voiceOwnFields}
      ownSteps={1}
      onFinish={onFinish}
    />
  )
}