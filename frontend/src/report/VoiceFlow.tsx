import { useEffect, useRef, useState, type ReactNode } from 'react'
import CaseActionForm from './CaseActionForm'
import CaseDetailsForm from './CaseDetailsForm'
import CaseHeader from './CaseHeader'
import CaseSummary from './CaseSummary'
import {
  actionFilled,
  detailsFilled,
  emptyCaseAction,
  emptyCaseDetails,
  type CaseAction,
  type CaseDetails,
} from './options'
import { voiceOwnFields, voiceProgress } from './progress'
import { toCreateInput, useCaseSubmit } from './submitCase'
import VoiceNoteStep, { type VoiceNoteDraft } from './VoiceNoteStep'
import VoiceTranscriptStep, { type VoiceTranscriptResult } from './VoiceTranscriptStep'
import '../ImageFlow.css'

type VoiceFlowProps = {
  /** Back from the first step: nothing is kept. */
  onExit: () => void
  /** "Back to home" on the confirmation screen. */
  onFinish: () => void
}

type Step = 'note' | 'transcript' | 'details' | 'action' | 'done'

/** Voice note 2 text, kept together with the recording it belongs to. */
type SavedTranscript = VoiceTranscriptResult & { recording: Blob }

/** "voice-note.webm" etc. The backend checks the file type itself, not this name. */
function recordingFilename(recording: Blob) {
  const subtype = recording.type.split(';')[0].split('/')[1]
  return `voice-note.${subtype === 'mp4' ? 'm4a' : subtype || 'webm'}`
}

/**
 * Logging a case from a voice note: Voice note 1 (project, source, title, time,
 * recording), Voice note 2 (transcript), then the same details and action steps
 * and confirmation as the image flow.
 * "Submit report" saves the case and uploads the recording (submitCase.ts).
 */
export default function VoiceFlow({ onExit, onFinish }: VoiceFlowProps) {
  const [step, setStep] = useState<Step>('note')
  // Kept while moving between steps, so Back shows what the user already entered.
  const [draft, setDraft] = useState<VoiceNoteDraft | null>(null)
  const [transcript, setTranscript] = useState<SavedTranscript | null>(null)
  const [details, setDetails] = useState<CaseDetails>(emptyCaseDetails)
  const [action, setAction] = useState<CaseAction>(emptyCaseAction)
  const [caseNumber, setCaseNumber] = useState<string | null>(null)
  const { submit, isSending, error: submitError } = useCaseSubmit()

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

  if (step === 'details') {
    return (
      <SharedStep
        heading="Add details"
        percent={voiceProgress(voiceOwnFields + detailsFilled(details), 2)}
        onBack={() => setStep('transcript')}
      >
        <CaseDetailsForm value={details} onChange={setDetails} onNext={() => setStep('action')} />
      </SharedStep>
    )
  }

  const filled = voiceOwnFields + detailsFilled(details) + actionFilled(action)

  async function submitCase() {
    if (!draft || !transcript) return
    const input = toCreateInput({
      projectId: draft.projectId,
      title: draft.title,
      occurredAt: draft.occurredAt,
      source: draft.source,
      description: transcript.transcript,
      notes: [transcript.additionalNote],
      details,
      action,
    })
    const recording = { file: draft.recording, filename: recordingFilename(draft.recording) }
    const saved = await submit(input, [recording])
    if (saved) {
      setCaseNumber(saved.case_number)
      setStep('done')
    }
  }

  if (step === 'action') {
    return (
      <SharedStep
        heading="Cause and action"
        percent={voiceProgress(filled, 3)}
        onBack={() => setStep('details')}
      >
        <CaseActionForm
          value={action}
          onChange={setAction}
          onSubmit={submitCase}
          isSubmitting={isSending}
          submitError={submitError}
        />
      </SharedStep>
    )
  }

  return (
    <SharedStep heading="Thank you!" percent={voiceProgress(filled, 4)} caseNumber={caseNumber}>
      <CaseSummary title={draft.title} details={details} action={action} onExit={onFinish} />
    </SharedStep>
  )
}

type SharedStepProps = {
  heading: string
  percent: number
  /** Leave out on the last screen, which has no Back. */
  onBack?: () => void
  caseNumber?: string | null
  children: ReactNode
}

/** Page around a step shared with the image flow: header, heading and the step itself. */
function SharedStep({ heading, percent, onBack, caseNumber, children }: SharedStepProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Move focus to the heading on each new screen, so screen readers announce it.
  useEffect(() => {
    headingRef.current?.focus()
  }, [heading])

  return (
    <main className="workspace-main image-flow" aria-labelledby="voice-flow-title">
      <CaseHeader onBack={onBack} percent={percent} caseNumber={caseNumber} />
      <h1 id="voice-flow-title" ref={headingRef} tabIndex={-1}>
        {heading}
      </h1>
      {children}
    </main>
  )
}
