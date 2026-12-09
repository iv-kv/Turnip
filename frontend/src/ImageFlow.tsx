import ImageAnnotator from './ImageAnnotator'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import CaseActionForm from './report/CaseActionForm'
import CaseDetailsForm from './report/CaseDetailsForm'
import CaseHeader from './report/CaseHeader'
import CaseSummary from './report/CaseSummary'
import GeneralDetailsForm from './report/GeneralDetailsForm'
import {
  categoryLabel,
  categoryOptions,
  isDesignCategory,
  type CaseCategory,
} from './report/categories'
import {
  designRequiredFields,
  emptyGeneralDetails,
  generalAsCaseDetails,
  generalDetailsFilled,
  generalRequiredFields,
  type DetailSuggestions,
  type GeneralDetails,
} from './report/details'
import {
  describeRisk,
  detailsFilled,
  disciplineOptions,
  emptyCaseAction,
  emptyCaseDetails,
  labelOf,
  phaseOptions,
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
  action: 'Review and send',
  done: 'Report sent',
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

// TEMPORARY PLACEHOLDER: the category "suggested" from every image. Replace with what the
// image analysis returns.
const placeholderCategory: CaseCategory = 'design'

// TEMPORARY PLACEHOLDER: the discipline and design phase "suggested" from every image,
// pre-filled on Add details. Replace with what the image analysis returns.
// The values are the backend codes from options.ts.
const placeholderDetailSuggestions: DetailSuggestions = {
  discipline: 'RIB',
  phase: 'detailed_design',
}

// Required fields on the action step in this flow: the cause answer and the case officer.
// (The solution is left out here; it's added later on the report page.)
const actionRequiredFields = 2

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
 * Logging a case from an image: a screenshot of an email, letter or message, a marked-up
 * drawing or a photo.
 * Step 1 (image) collects the image, category, project, title and date. The category decides
 * step 2: design deviations get the shared CaseDetailsForm (with suggested discipline and
 * phase), all other categories the GeneralDetailsForm. Step 3 shows a short review and the
 * shared CaseActionForm (root cause, case officer, follow-up actions; the solution is added
 * later on the report page). Then a confirmation screen.
 * "Send report" saves the case and uploads the image (report/submitCase.ts).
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
  // Category: decides which details step comes next. Suggested after the image analysis.
  const [category, setCategory] = useState<CaseCategory | ''>('')
  const [categorySuggested, setCategorySuggested] = useState(false)
  const [projectId, setProjectId] = useState<number | null>(null)

  // Step 2: design details (shared with the voice flow) or general details, depending on the
  // category. Kept separately, so switching category loses nothing; only the details of the
  // current category are used. Severity has no default on purpose: a pre-selected "Medium"
  // tends to be left as it is.
  const [details, setDetails] = useState<CaseDetails>(emptyCaseDetails)
  // Discipline and phase suggested by the image analysis (empty until an image is analysed).
  const [detailSuggestions, setDetailSuggestions] = useState<DetailSuggestions>({})
  const [generalDetails, setGeneralDetails] = useState<GeneralDetails>(emptyGeneralDetails)

  // Step 3, shared with the voice flow (see report/).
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

  // Design until a category is chosen.
  const isDesign = category === '' || isDesignCategory(category)
  // The details that are saved: the design details, or the general details in the same shape.
  const caseDetails = isDesign ? details : generalAsCaseDetails(generalDetails)

  // The ring counts required fields plus completed steps, so it goes up on "Next"
  // and down again on "Back". Optional fields (regulation, note, follow-up actions)
  // don't count, so the ring can reach 100% without them.
  const ownFields = [title.trim(), occurredAt, image, category]
  const totalSteps = 3
  const done =
    ownFields.filter(Boolean).length +
    (isDesign ? detailsFilled(details) : generalDetailsFilled(generalDetails)) +
    [action.causeAnswer, action.caseOfficerId].filter(Boolean).length +
    completedBefore[step]
  const progress = Math.round(
    (done /
      (ownFields.length +
        (isDesign ? designRequiredFields : generalRequiredFields) +
        actionRequiredFields +
        totalSteps)) *
      100,
  )

  const occurredAtText = occurredAt
    ? new Date(occurredAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : ''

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
    // Same for the category: a category the user chose themselves stays.
    const keepOwnCategory = category !== '' && !categorySuggested
    setIsProcessing(true)
    window.clearTimeout(processingTimer.current)
    // TEMPORARY PLACEHOLDER: pretends to analyse the image for 1.5 seconds and then fills in
    // a fixed category, title, discipline and phase. Replace with a real call to the backend
    // (image analysis) once that exists; what it returns goes into the setters below.
    processingTimer.current = window.setTimeout(() => {
      setIsProcessing(false)
      if (!keepOwnTitle) {
        setTitle(placeholderTitle)
        setTitleSuggested(true)
      }
      if (!keepOwnCategory) {
        setCategory(placeholderCategory)
        setCategorySuggested(true)
      }
      // Pre-fill discipline and phase, but only where the user hasn't chosen anything yet.
      setDetailSuggestions(placeholderDetailSuggestions)
      setDetails((current) => ({
        ...current,
        discipline: current.discipline || placeholderDetailSuggestions.discipline || '',
        phase: current.phase || placeholderDetailSuggestions.phase || '',
      }))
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
    if (categorySuggested) {
      setCategory('')
      setCategorySuggested(false)
    }
    // Same for discipline and phase: clear them only if they are still the suggested values.
    setDetails((current) => ({
      ...current,
      discipline: current.discipline === detailSuggestions.discipline ? '' : current.discipline,
      phase: current.phase === detailSuggestions.phase ? '' : current.phase,
    }))
    setDetailSuggestions({})
  }

  function handleNext(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // the browser already checked the category, title and project
    setStep('details')
  }

  async function submitCase() {
    if (!projectId) return
    // The backend has no category field yet, so non-design categories are saved in the note.
    // TODO: send the category as its own field once the backend has a column for it.
    const notes = isDesign
      ? []
      : [
          `Category: ${categoryLabel(category)}`,
          generalDetails.involved.trim() ? `Involved: ${generalDetails.involved.trim()}` : '',
        ]
    const input = toCreateInput({
      projectId,
      title,
      occurredAt,
      notes,
      details: caseDetails,
      action,
    })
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
            Add an image of the issue. Turnip suggests the category, title and details for you.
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
                      Analysing image and preparing suggestions…
                    </p>
                  )}
                  <div className="image-flow-image-actions">
                    <button
                      className="text-button"
                      type="button"
                      disabled={isProcessing}
                      onClick={() => setIsMarkingUp(true)}
                    >
                      {originalImage ? 'Add more markings' : 'Add markings'}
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
                    <span>For example an email, a letter, a message or a marked-up drawing.</span>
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

            {/* Category: decides which details step comes next. Suggested from the image. */}
            <fieldset className="image-flow-category" disabled={isProcessing}>
              <legend>
                Category
                {categorySuggested && <span className="image-flow-suggested">Suggested</span>}
              </legend>
              <div className="image-flow-pills">
                {categoryOptions.map((option) => (
                  <label className="image-flow-pill" key={option.value}>
                    <input
                      type="radio"
                      name="image-flow-category"
                      value={option.value}
                      required
                      checked={category === option.value}
                      onChange={() => {
                        setCategory(option.value)
                        setCategorySuggested(false) // chosen: it's the user's own choice now
                      }}
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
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

      {step === 'details' && isDesign && (
        <CaseDetailsForm
          value={details}
          onChange={setDetails}
          suggestions={detailSuggestions}
          onNext={() => setStep('action')}
        />
      )}

      {step === 'details' && !isDesign && (
        <GeneralDetailsForm
          value={generalDetails}
          onChange={setGeneralDetails}
          onNext={() => setStep('action')}
        />
      )}

      {step === 'action' && (
        <>
          {/* Compact summary of steps 1 and 2, each with a link back to change it. */}
          <section className="image-flow-review" aria-label="Your report">
            <div className="image-flow-review-section">
              {image && (
                <div className="image-flow-review-thumb">
                  <ImagePreview file={image} />
                </div>
              )}
              <dl className="image-flow-review-list">
                <dt>Category</dt>
                <dd>{categoryLabel(category)}</dd>
                <dt>Title</dt>
                <dd>{title}</dd>
                <dt>Date and time</dt>
                <dd>{occurredAtText}</dd>
              </dl>
              <button
                className="text-button"
                type="button"
                aria-label="Edit image, category, title and date"
                onClick={() => setStep('image')}
              >
                Edit
              </button>
            </div>

            <div className="image-flow-review-section">
              <dl className="image-flow-review-list">
                {isDesign && (
                  <>
                    <dt>Discipline</dt>
                    <dd>
                      {labelOf(disciplineOptions, details.discipline)} ·{' '}
                      {labelOf(phaseOptions, details.phase)}
                    </dd>
                  </>
                )}
                {!isDesign && generalDetails.involved.trim() && (
                  <>
                    <dt>Involved</dt>
                    <dd>{generalDetails.involved}</dd>
                  </>
                )}
                {caseDetails.probability && caseDetails.consequence && (
                  <>
                    <dt>Risk</dt>
                    <dd>{describeRisk(caseDetails.probability, caseDetails.consequence)}</dd>
                  </>
                )}
                {isDesign && details.regulation.trim() && (
                  <>
                    <dt>Regulation</dt>
                    <dd>{details.regulation}</dd>
                  </>
                )}
                {caseDetails.note.trim() && (
                  <>
                    <dt>Note</dt>
                    <dd>{caseDetails.note}</dd>
                  </>
                )}
              </dl>
              <button
                className="text-button"
                type="button"
                aria-label="Edit details"
                onClick={() => setStep('details')}
              >
                Edit
              </button>
            </div>
          </section>

          <CaseActionForm
            value={action}
            onChange={setAction}
            onSubmit={submitCase}
            isSubmitting={isSending}
            submitError={submitError}
            showSolution={false}
          />
        </>
      )}

      {step === 'done' && (
        <CaseSummary title={title} details={caseDetails} action={action} onExit={onFinish} />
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