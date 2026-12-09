import ImageAnnotator from './ImageAnnotator'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import CaseActionForm from './report/CaseActionForm'
import CaseDetailsForm from './report/CaseDetailsForm'
import CaseHeader from './report/CaseHeader'
import CaseSummary from './report/CaseSummary'
import {
  actionFilled,
  detailsFilled,
  emptyCaseAction,
  emptyCaseDetails,
  sharedRequiredFields,
  type CaseAction,
  type CaseDetails,
} from './report/options'
import ProjectPicker from './report/ProjectPicker'
import { toCreateInput, useCaseSubmit } from './report/submitCase'
import './ImageFlow.css'

type ImageFlowProps = {
  /** Back from the first step (to the screen it was opened from). Nothing is kept. */
  onExit: () => void
  /** "Back to home" on the confirmation screen. */
  onFinish: () => void
}

type Step = 'image' | 'details' | 'action' | 'done'

const headings: Record<Step, string> = {
  image: 'Add an image',
  details: 'Add details',
  action: 'Cause and action',
  done: 'Thank you!',
}

// Where "Back" goes from each step (null = leave the flow).
const previousStep: Record<Step, Step | null> = {
  image: null,
  details: 'image',
  action: 'details',
  done: null,
}

// How many steps are completed when you are on a step (for the progress ring).
const completedBefore: Record<Step, number> = { image: 0, details: 1, action: 2, done: 3 }

// Same types and size limit as the backend accepts for photos (routers/attachments.py).
const imageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
const imageAccept = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif'
const maxImageBytes = 10 * 1024 * 1024

// TEMPORARY PLACEHOLDER: the title "generated" from every image until real image
// analysis exists in the backend (see pickImage).
const placeholderTitle = 'Possible design deviation in drawing'

/** The current local time in the format a datetime-local input uses: "2026-12-08T14:05". */
function localNow() {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return (
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` +
    `T${pad(now.getHours())}:${pad(now.getMinutes())}`
  )
}

/**
 * Logging a case from an image: a site photo, a screenshot or a marked-up drawing.
 * Step 1 (image) collects title, date and the image; step 2 (details) collects
 * discipline, design phase, severity (probability × consequence), regulation and a note;
 * step 3 (action) collects the root cause, the chosen solution, the case officer and
 * follow-up actions; then a confirmation screen.
 * Steps 2 and 3 and the confirmation are shared with the voice flow (see report/).
 * "Submit report" saves the case and uploads the image (report/submitCase.ts).
 */
export default function ImageFlow({ onExit, onFinish }: ImageFlowProps) {
  const [step, setStep] = useState<Step>('image')
  const [title, setTitle] = useState('')
  const [occurredAt, setOccurredAt] = useState(localNow)
  const [image, setImage] = useState<File | null>(null)
  const [imageError, setImageError] = useState('')
  // Marking up: the editor is open; originalImage keeps the unmarked image so markings can be removed.
  const [isMarkingUp, setIsMarkingUp] = useState(false)
  const [originalImage, setOriginalImage] = useState<File | null>(null)
  // True while the (mocked) image analysis runs after an image is added.
  const [isProcessing, setIsProcessing] = useState(false)
  // True while the title is the generated suggestion; false once the user edits it.
  const [titleSuggested, setTitleSuggested] = useState(false)

  const [projectId, setProjectId] = useState<number | null>(null)

  // Steps 2 and 3, shared with the voice flow (see report/). Severity has no default
  // on purpose: a pre-selected "Medium" tends to be left as it is.
  const [details, setDetails] = useState<CaseDetails>(emptyCaseDetails)
  const [action, setAction] = useState<CaseAction>(emptyCaseAction)
  const [caseNumber, setCaseNumber] = useState<string | null>(null)
  const { submit, isSending, error: submitError } = useCaseSubmit()

  const headingRef = useRef<HTMLHeadingElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const processingTimer = useRef<number | undefined>(undefined)

  // Move focus to the heading on each new screen, so screen readers announce it.
  useEffect(() => {
    headingRef.current?.focus()
  }, [step])

  // Stop a running analysis if the user leaves the flow.
  useEffect(() => () => window.clearTimeout(processingTimer.current), [])

  // The ring counts required fields plus completed steps, so it goes up on "Next"
  // and down again on "Back". Optional fields (regulation, note, follow-up actions)
  // don't count, so the ring can reach 100% without them.
  const ownFields = [title.trim(), occurredAt, image]
  const totalSteps = 3
  const done =
    ownFields.filter(Boolean).length +
    detailsFilled(details) +
    actionFilled(action) +
    completedBefore[step]
  const progress = Math.round(
    (done / (ownFields.length + sharedRequiredFields + totalSteps)) * 100,
  )

  function pickImage(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = '' // so choosing the same file again still triggers onChange
    if (!file) return

    if (!imageTypes.includes(file.type.toLowerCase()) || file.size > maxImageBytes) {
      setImageError('Choose a JPEG, PNG, WebP or HEIC image up to 10 MB.')
      return
    }
    setImageError('')
    setImage(file)
    setOriginalImage(null) // a new image has no markings yet

    // Keep a title the user typed themselves; otherwise suggest one from the image.
    const keepOwnTitle = title.trim() !== '' && !titleSuggested
    setIsProcessing(true)
    window.clearTimeout(processingTimer.current)
    // TEMPORARY PLACEHOLDER: pretends to analyse the image for 1.5 seconds and then
    // fills in a fixed title. Replace with a real call to the backend (image analysis)
    // once that exists; the title it returns goes into setTitle below.
    processingTimer.current = window.setTimeout(() => {
      setIsProcessing(false)
      if (!keepOwnTitle) {
        setTitle(placeholderTitle)
        setTitleSuggested(true)
      }
    }, 1500)
  }

  function removeImage() {
    window.clearTimeout(processingTimer.current)
    setIsProcessing(false)
    setImage(null)
    setOriginalImage(null)
    setIsMarkingUp(false)
    // A suggested title belonged to that image, so it goes too. A typed title stays.
    if (titleSuggested) {
      setTitle('')
      setTitleSuggested(false)
    }
  }

  function handleNext(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // the browser already checked that the title is filled in
    setStep('details')
  }

  async function submitCase() {
    if (!projectId) return
    const input = toCreateInput({ projectId, title, occurredAt, details, action })
    const uploads = image ? [{ file: image, filename: image.name || 'image.jpg' }] : []
    const saved = await submit(input, uploads)
    if (saved) {
      setCaseNumber(saved.case_number)
      setStep('done')
    }
  }

  const backTo = previousStep[step]

  return (
    <main className="workspace-main image-flow" aria-labelledby="image-flow-title">
      <CaseHeader
        onBack={step === 'done' ? undefined : () => (backTo ? setStep(backTo) : onExit())}
        percent={progress}
        caseNumber={caseNumber}
      />

      <h1 id="image-flow-title" ref={headingRef} tabIndex={-1}>
        {headings[step]}
      </h1>

      {step === 'image' && (
        <>
          <p className="workspace-intro">
            Start from a site photo, a screenshot or a marked-up drawing.
          </p>

          <form className="image-flow-form" onSubmit={handleNext}>
            {/* Image first: the title will later be suggested from it. */}
            <fieldset className="image-flow-image">
              <legend>Image</legend>

              <input
                ref={fileInput}
                type="file"
                accept={imageAccept}
                hidden
                onChange={(event) => pickImage(event.currentTarget)}
              />

              {image && isMarkingUp ? (
                <ImageAnnotator
                  file={image}
                  onSave={(marked) => {
                    if (!originalImage) setOriginalImage(image) // keep the unmarked version
                    setImage(marked)
                    setIsMarkingUp(false)
                  }}
                  onCancel={() => setIsMarkingUp(false)}
                />
              ) : image ? (
                <div className="image-flow-preview">
                  <ImagePreview file={image} />
                  {isProcessing && (
                    <p className="image-flow-processing" role="status">
                      <span className="image-flow-spinner" aria-hidden="true" />
                      Analysing image and generating a title…
                    </p>
                  )}
                  <div className="image-flow-image-actions">
                    <button
                      className="text-button"
                      type="button"
                      disabled={isProcessing}
                      onClick={() => setIsMarkingUp(true)}
                    >
                      ✏️ {originalImage ? 'Add more markings' : 'Add markings'}
                    </button>
                    {originalImage && (
                      <button
                        className="text-button"
                        type="button"
                        onClick={() => {
                          setImage(originalImage)
                          setOriginalImage(null)
                        }}
                      >
                        Remove markings
                      </button>
                    )}
                    <button className="text-button" type="button" onClick={removeImage}>
                      Remove image
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className="workspace-card image-card"
                  type="button"
                  onClick={() => fileInput.current?.click()}
                >
                  <span className="workspace-card-copy">
                    <strong>Choose a file or screenshot</strong>
                    <span>For example a marked-up drawing from Bluebeam.</span>
                  </span>
                  <span aria-hidden="true">→</span>
                </button>
              )}

              {imageError && (
                <p className="image-flow-error" role="alert">
                  {imageError}
                </p>
              )}
            </fieldset>

            <div className="login-field">
              <label htmlFor="image-flow-case-title">
                Title
                {titleSuggested && <span className="image-flow-suggested">Suggested</span>}
              </label>
              <input
                id="image-flow-case-title"
                type="text"
                maxLength={200}
                required
                disabled={isProcessing}
                placeholder={isProcessing ? 'Generating title…' : undefined}
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value)
                  setTitleSuggested(false) // edited: it's the user's own title now
                }}
              />
            </div>

            <ProjectPicker id="image-flow-project" value={projectId} onChange={setProjectId} />

            <div className="login-field">
              <label htmlFor="image-flow-occurred-at">Date and time</label>
              <input
                id="image-flow-occurred-at"
                type="datetime-local"
                value={occurredAt}
                onChange={(event) => setOccurredAt(event.target.value)}
              />
            </div>

            <button
              className="primary-button image-flow-next"
              type="submit"
              disabled={isProcessing || isMarkingUp}
            >
              Next
            </button>
          </form>
        </>
      )}

      {step === 'details' && (
        <CaseDetailsForm value={details} onChange={setDetails} onNext={() => setStep('action')} />
      )}

      {step === 'action' && (
        <CaseActionForm
          value={action}
          onChange={setAction}
          onSubmit={submitCase}
          isSubmitting={isSending}
          submitError={submitError}
        />
      )}

      {step === 'done' && (
        <CaseSummary title={title} details={details} action={action} onExit={onFinish} />
      )}
    </main>
  )
}

/** Shows a picked file without uploading it, and frees the memory when it changes. */
function ImagePreview({ file }: { file: File }) {
  const imageRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const url = URL.createObjectURL(file)
    if (imageRef.current) imageRef.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  return <img ref={imageRef} alt={`Selected image: ${file.name}`} />
}
