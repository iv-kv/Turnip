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

/**
 * Logging a case from a voice note: Voice note 1 (project, source, title, time,
 * recording), Voice note 2 (transcript), then the same details and action steps
 * and confirmation as the image flow.
 * Nothing is sent to the server yet: everything lives in this component's state.
 */
export default function VoiceFlow({ onExit, onFinish }: VoiceFlowProps) {
  const [step, setStep] = useState<Step>('note')
  // Kept while moving between steps, so Back shows what the user already entered.
  const [draft, setDraft] = useState<VoiceNoteDraft | null>(null)
  const [transcript, setTranscript] = useState<SavedTranscript | null>(null)
  const [details, setDetails] = useState<CaseDetails>(emptyCaseDetails)
  const [action, setAction] = useState<CaseAction>(emptyCaseAction)

  if (step === 'note' || !draft) {
    return (
      <VoiceNoteStep
        initialDraft={draft}
        onBack={onExit}
        onNext={(next) => {
          setDraft(next)
          // A new recording needs a new transcript.
          if (transcript?.recording !== next.recording) setTranscript(null)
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
          // TODO: send the whole case to the backend (next commit).
          onSubmit={() => setStep('done')}
        />
      </SharedStep>
    )
  }

  return (
    <SharedStep heading="Thank you!" percent={voiceProgress(filled, 4)}>
      <CaseSummary title={draft.title} details={details} action={action} onExit={onFinish} />
    </SharedStep>
  )
}

type SharedStepProps = {
  heading: string
  percent: number
  /** Leave out on the last screen, which has no Back. */
  onBack?: () => void
  children: ReactNode
}

/** Page around a step shared with the image flow: header, heading and the step itself. */
function SharedStep({ heading, percent, onBack, children }: SharedStepProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Move focus to the heading on each new screen, so screen readers announce it.
  useEffect(() => {
    headingRef.current?.focus()
  }, [heading])

  return (
    <main className="workspace-main image-flow" aria-labelledby="voice-flow-title">
      <CaseHeader onBack={onBack} percent={percent} />
      <h1 id="voice-flow-title" ref={headingRef} tabIndex={-1}>
        {heading}
      </h1>
      {children}
    </main>
  )
}
