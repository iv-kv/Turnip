import ImageAnnotator from './ImageAnnotator'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import DetailsStep from './report/DetailsStep'
import GeneralDetailsStep from './report/GeneralDetailsStep'
import {
  categoryLabel,
  categoryOptions,
  isDesignCategory,
  type CaseCategory,
} from './report/categories'
import {
  countFilledDetails,
  countFilledGeneralDetails,
  detailFieldCount,
  emptyDetails,
  emptyGeneralDetails,
  generalDetailFieldCount,
  type CaseDetails,
  type DetailSuggestions,
  type GeneralDetails,
} from './report/details'
import './ImageFlow.css'

type ImageFlowProps = {
  /** Leaves the flow (back to the screen it was opened from). Nothing is kept. */
  onExit: () => void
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
// shown pre-filled on Add details. Replace with what the image analysis returns.
const placeholderDetailSuggestions: DetailSuggestions = {
  discipline: 'RIB',
  phase: 'Detailed design',
}

// How the user answers "Is this the cause?". Optional: no answer counts as "Not sure yet",
// so nobody is forced to guess (a forced guess would only add wrong data).
type CauseAnswer = '' | 'yes' | 'unsure'
const causeAnswers: { value: Exclude<CauseAnswer, ''>; label: string }[] = [
  { value: 'yes', label: 'Yes' },
  { value: 'unsure', label: 'Not sure yet' },
]

// TEMPORARY PLACEHOLDER: the cause "suggested" for every case until the knowledge bank / AI
// exists in the backend. Replace with the suggestion the API returns.
const placeholderCause = 'Missing coordination between disciplines'

// TEMPORARY PLACEHOLDER: people in the company. Replace with users from the backend.
const people = ['Aleksandra Høye', 'Markus Lindqvist', 'Ingrid Berg']
const actionStatuses = ['Not started', 'In progress', 'Done']

type FollowUpAction = {
  id: number
  description: string
  owner: string
  deadline: string
  status: string
}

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
 * Step 1 (image) collects the image, category, title and date. The category decides step 2:
 * design deviations get the shared DetailsStep, all other categories the shared
 * GeneralDetailsStep (both in report/, so the voice flow can use them too);
 * step 3 (action) collects the root cause, the case officer and
 * follow-up actions; then a confirmation screen.
 * Nothing is sent to the server yet: everything lives in this component's state.
 */
export default function ImageFlow({ onExit }: ImageFlowProps) {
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

  // Step 2: details, filled in on the shared DetailsStep and kept here for Back and the summary.
  const [details, setDetails] = useState<CaseDetails>(emptyDetails)
  // Discipline and phase suggested by the image analysis (empty until an image is analysed).
  const [detailSuggestions, setDetailSuggestions] = useState<DetailSuggestions>({})
  // Step 2 for all other categories. Kept separately, so switching category loses nothing;
  // only the details of the current category are used.
  const [generalDetails, setGeneralDetails] = useState<GeneralDetails>(emptyGeneralDetails)

  // Step 3: review and send. Root cause (optional), who follows the case up, and optional
  // follow-up actions. (Choosing a solution was removed: reporting only sends the case on.)
  // The root cause starts as the suggestion, like the title; editing it removes "Suggested".
  const [rootCause, setRootCause] = useState(placeholderCause)
  const [rootCauseSuggested, setRootCauseSuggested] = useState(true)
  const [causeAnswer, setCauseAnswer] = useState<CauseAnswer>('')
  const [caseResponsible, setCaseResponsible] = useState('')
  const [actions, setActions] = useState<FollowUpAction[]>([])
  const nextActionId = useRef(1)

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
  // and down again on "Back". Optional fields (regulation, note, root cause, follow-up actions)
  // don't count, so the ring can reach 100% without them.
  // The details fields are counted by the details step, so they're passed in separately.
  // Only the details of the chosen category count (design until a category is chosen).
  const isDesign = category === '' || isDesignCategory(category)
  const fields = [title.trim(), occurredAt, image, category, caseResponsible]
  const totalSteps = 3
  const activeDetailFieldCount = isDesign ? detailFieldCount : generalDetailFieldCount
  function progressWith(filledDetailFields: number) {
    const done = fields.filter(Boolean).length + filledDetailFields + completedBefore[step]
    return Math.round((done / (fields.length + activeDetailFieldCount + totalSteps)) * 100)
  }
  const progress = progressWith(
    isDesign ? countFilledDetails(details) : countFilledGeneralDetails(generalDetails),
  )
  // The details of the chosen category, for the summaries.
  const risk = isDesign ? details : generalDetails
  const detailNote = isDesign ? details.note : generalDetails.note

  // What the case ends up with, for the confirmation screen.
  // No answer to "Is this the cause?" counts as "Not sure yet".
  const causeSummary = rootCause.trim()
    ? `${rootCause.trim()} (${causeAnswer === 'yes' ? 'confirmed' : 'not sure yet'})`
    : 'Not sure yet'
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
    // TEMPORARY PLACEHOLDER: pretends to analyse the image for 1.5 seconds and then
    // fills in a fixed category, title, discipline and phase. Replace with a real call to the backend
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
      setDetailSuggestions(placeholderDetailSuggestions)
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
    event.preventDefault() // the browser already checked the category and the title
    setStep('details')
  }

  function handleSubmitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // the browser already checked that a case responsible is chosen
    // TODO: send the whole case to the backend once the case endpoints exist.
    setStep('done')
  }

  function addAction() {
    const id = nextActionId.current++
    setActions((list) => [
      ...list,
      { id, description: '', owner: '', deadline: '', status: actionStatuses[0] },
    ])
  }

  function updateAction(id: number, change: Partial<FollowUpAction>) {
    setActions((list) => list.map((item) => (item.id === id ? { ...item, ...change } : item)))
  }

  function removeAction(id: number) {
    setActions((list) => list.filter((item) => item.id !== id))
  }

  const backTo = previousStep[step]

  // Step 2 is a shared "Add details" screen; it brings its own header and layout.
  // Design deviations get the design details, all other categories the general details.
  if (step === 'details' && !isDesign) {
    return (
      <GeneralDetailsStep
        initialDetails={generalDetails}
        progress={progressWith}
        onBack={(current) => {
          setGeneralDetails(current)
          setStep('image')
        }}
        onNext={(chosen) => {
          setGeneralDetails(chosen)
          setStep('action')
        }}
      />
    )
  }
  if (step === 'details') {
    return (
      <DetailsStep
        initialDetails={details}
        suggestions={detailSuggestions}
        progress={progressWith}
        onBack={(current) => {
          setDetails(current)
          setStep('image')
        }}
        onNext={(chosen) => {
          setDetails(chosen)
          setStep('action')
        }}
      />
    )
  }

  return (
    <main className="workspace-main image-flow" aria-labelledby="image-flow-title">
      <div className="image-flow-top">
        {step !== 'done' ? (
          <button
            className="text-button login-back"
            type="button"
            onClick={() => (backTo ? setStep(backTo) : onExit())}
          >
            <span aria-hidden="true">←</span> Back
          </button>
        ) : (
          <span />
        )}

        <div className="image-flow-status">
          <div className="image-flow-case">
            <span className="image-flow-case-label">Case number</span>
            {/* TEMPORARY PLACEHOLDER: the real case number (e.g. AVV-2026-0142) must come
                from the backend, which creates the case when the flow starts. That needs a
                database change (case number + status columns), postponed until the voice
                flow is merged. Replace the dots with the number from the API then. */}
            <span className="image-flow-case-number">
              AVV-{new Date().getFullYear()}-····
            </span>
          </div>
          <ProgressRing percent={progress} />
        </div>
      </div>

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

      {step === 'action' && (
        <>
          <p className="workspace-intro">
            Check your report, then choose who should follow it up.
          </p>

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
                      {details.discipline} · {details.phase}
                    </dd>
                  </>
                )}
                {!isDesign && generalDetails.involved.trim() && (
                  <>
                    <dt>Involved</dt>
                    <dd>{generalDetails.involved}</dd>
                  </>
                )}
                <dt>Risk</dt>
                <dd>
                  Probability {risk.probability} × Consequence {risk.consequence}
                </dd>
                {isDesign && details.regulation.trim() && (
                  <>
                    <dt>Regulation</dt>
                    <dd>{details.regulation}</dd>
                  </>
                )}
                {detailNote.trim() && (
                  <>
                    <dt>Note</dt>
                    <dd>{detailNote}</dd>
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

          <form className="image-flow-form" onSubmit={handleSubmitReport}>
            {/* 1. Root cause (optional): pre-filled with the suggestion, like the title. */}
            <div className="login-field">
              <label htmlFor="image-flow-root-cause">
                Root cause
                {rootCauseSuggested && <span className="image-flow-suggested">Suggested</span>}
              </label>
              <input
                id="image-flow-root-cause"
                type="text"
                maxLength={200}
                placeholder="What caused the deviation?"
                value={rootCause}
                onChange={(event) => {
                  setRootCause(event.target.value)
                  setRootCauseSuggested(false) // edited: it's the user's own cause now
                }}
              />
            </div>

            <div className="image-flow-cause-question">
              <p className="image-flow-hint" id="image-flow-cause-question">
                Is this the cause? If you skip this, it is saved as "Not sure yet".
              </p>
              <div
                className="image-flow-pills"
                role="radiogroup"
                aria-labelledby="image-flow-cause-question"
              >
                {causeAnswers.map((answer) => (
                  <label className="image-flow-pill" key={answer.value}>
                    <input
                      type="radio"
                      name="image-flow-cause-answer"
                      value={answer.value}
                      checked={causeAnswer === answer.value}
                      onChange={() => setCauseAnswer(answer.value)}
                    />
                    <span>{answer.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* 2. Case responsible: who the report is sent to and who follows it up. */}
            <div className="login-field">
              <label htmlFor="image-flow-case-responsible">Case responsible</label>
              <p className="image-flow-hint" id="image-flow-case-responsible-hint">
                The person responsible for following up this case.
              </p>
              <select
                id="image-flow-case-responsible"
                required
                aria-describedby="image-flow-case-responsible-hint"
                value={caseResponsible}
                onChange={(event) => setCaseResponsible(event.target.value)}
              >
                <option value="" disabled>
                  Choose case responsible
                </option>
                {people.map((person) => (
                  <option key={person}>{person}</option>
                ))}
              </select>
            </div>

            {/* 3. Follow-up actions (optional): who does what, by when. */}
            <fieldset className="image-flow-group">
              <legend>Follow-up actions (optional)</legend>

              {actions.length > 0 && (
                <ul className="image-flow-actions">
                  {actions.map((item, index) => (
                    <li className="image-flow-action" key={item.id}>
                      <div className="login-field image-flow-action-description">
                        <input
                          type="text"
                          required
                          aria-label={`Action ${index + 1}: description`}
                          placeholder="What needs to be done?"
                          value={item.description}
                          onChange={(event) =>
                            updateAction(item.id, { description: event.target.value })
                          }
                        />
                      </div>
                      <div className="login-field">
                        <select
                          aria-label={`Action ${index + 1}: owner`}
                          value={item.owner}
                          onChange={(event) => updateAction(item.id, { owner: event.target.value })}
                        >
                          <option value="">Owner</option>
                          {people.map((person) => (
                            <option key={person}>{person}</option>
                          ))}
                        </select>
                      </div>
                      <div className="login-field">
                        <input
                          type="date"
                          aria-label={`Action ${index + 1}: deadline`}
                          value={item.deadline}
                          onChange={(event) =>
                            updateAction(item.id, { deadline: event.target.value })
                          }
                        />
                      </div>
                      <div className="login-field">
                        <select
                          aria-label={`Action ${index + 1}: status`}
                          value={item.status}
                          onChange={(event) => updateAction(item.id, { status: event.target.value })}
                        >
                          {actionStatuses.map((status) => (
                            <option key={status}>{status}</option>
                          ))}
                        </select>
                      </div>
                      <button
                        className="text-button image-flow-action-remove"
                        type="button"
                        aria-label={`Remove action ${index + 1}`}
                        onClick={() => removeAction(item.id)}
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <button className="text-button image-flow-add" type="button" onClick={addAction}>
                + New action
              </button>
            </fieldset>

            <button className="primary-button image-flow-next" type="submit">
              Send report
            </button>
          </form>
        </>
      )}

      {step === 'done' && (
        <>
          {/* TEMPORARY: nothing is sent yet; the backend will save the case and notify
              the case responsible once the case endpoints exist. */}
          <p className="image-flow-thanks-note">
            Your report has been sent to {caseResponsible}.
          </p>

          <dl className="image-flow-summary">
            <dt>Title</dt>
            <dd>{title}</dd>
            <dt>Category</dt>
            <dd>{categoryLabel(category)}</dd>
            {isDesign && (
              <>
                <dt>Discipline</dt>
                <dd>
                  {details.discipline} · {details.phase}
                </dd>
              </>
            )}
            {!isDesign && generalDetails.involved.trim() && (
              <>
                <dt>Involved</dt>
                <dd>{generalDetails.involved}</dd>
              </>
            )}
            <dt>Risk</dt>
            <dd>
              Probability {risk.probability} × Consequence {risk.consequence}
            </dd>
            <dt>Root cause</dt>
            <dd>{causeSummary}</dd>
            <dt>Case responsible</dt>
            <dd>{caseResponsible}</dd>
            {actions.length > 0 && (
              <>
                <dt>Follow-up actions</dt>
                <dd>{actions.length}</dd>
              </>
            )}
          </dl>

          <button className="primary-button image-flow-next" type="button" onClick={onExit}>
            Back to home
          </button>
        </>
      )}
    </main>
  )
}

/** Circle that fills up as the case gets more complete. */
export function ProgressRing({ percent }: { percent: number }) {
  const radius = 22
  const circumference = 2 * Math.PI * radius

  return (
    <div
      className="image-flow-ring"
      role="progressbar"
      aria-label="Case progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <svg viewBox="0 0 56 56" aria-hidden="true">
        <circle className="image-flow-ring-track" cx="28" cy="28" r={radius} />
        <circle
          className="image-flow-ring-fill"
          cx="28"
          cy="28"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - percent / 100)}
        />
      </svg>
      <span>{percent}%</span>
    </div>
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
