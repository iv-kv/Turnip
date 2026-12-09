import ImageAnnotator from './ImageAnnotator'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import './ImageFlow.css'

type ImageFlowProps = {
  /** Leaves the flow (back to the screen it was opened from). Nothing is kept. */
  onExit: () => void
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

// Options for step 2 (details). Codes follow the role abbreviations in the Turnip intro.
const disciplines = ['ARK', 'RIB', 'RIV', 'RIE', 'RIBr', 'RIAku', 'RIG', 'Other']
const phases = ['Concept', 'Preliminary design', 'Detailed design', 'Construction']
const levels = ['Low', 'Medium', 'High']

// Step 3 (action). Closed list of main causes, so causes can be compared across projects.
const causeCategories = [
  'Missing coordination between disciplines',
  'Regulation misinterpreted',
  'Wrong or outdated input data',
  'Modelling or drawing error',
  'Other',
]

// How the user answers the suggested cause. "Not sure yet" avoids forcing a guess,
// which would only add wrong data.
type CauseAnswer = '' | 'yes' | 'change' | 'unsure'
const causeAnswers: { value: Exclude<CauseAnswer, ''>; label: string }[] = [
  { value: 'yes', label: 'Yes' },
  { value: 'change', label: 'Change' },
  { value: 'unsure', label: 'Not sure yet' },
]

// TEMPORARY PLACEHOLDER: the cause and solutions "suggested" for every case until the
// knowledge bank / AI exists in the backend. Replace with the suggestions the API returns.
const placeholderCause = 'Missing coordination between disciplines'
const placeholderSolutions = [
  {
    id: 'meeting',
    title: 'Hold a coordination meeting between the disciplines involved',
    detail: 'Worked in 6 of 8 similar deviations',
  },
  {
    id: 'revision',
    title: 'Update the drawing and issue a new revision',
    detail: 'Worked in 4 of 5 similar deviations',
  },
  {
    id: 'clash-check',
    title: 'Run a clash check in the BIM model before the next delivery',
    detail: 'Worked in 3 of 4 similar deviations',
  },
]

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
 * Logging a case from an image: a site photo, a screenshot or a marked-up drawing.
 * Step 1 (image) collects title, date and the image; step 2 (details) collects
 * discipline, design phase, severity (probability × consequence), regulation and a note;
 * step 3 (action) collects the root cause, the chosen solution, the case officer and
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

  // Step 2: details. Severity is probability × consequence, and there's no default on purpose
  // (a pre-selected "Medium" tends to be left as it is).
  const [discipline, setDiscipline] = useState('')
  const [phase, setPhase] = useState('')
  const [probability, setProbability] = useState('')
  const [consequence, setConsequence] = useState('')
  const [regulation, setRegulation] = useState('')
  const [note, setNote] = useState('')
  const [riskError, setRiskError] = useState('')

  // Step 3: action. What Turnip wants most: the root cause and the solution.
  const [causeAnswer, setCauseAnswer] = useState<CauseAnswer>('')
  const [causeCategory, setCauseCategory] = useState('')
  const [otherCause, setOtherCause] = useState('')
  const [solution, setSolution] = useState('') // id of a suggestion, or 'own'
  const [ownSolution, setOwnSolution] = useState('')
  const [caseOfficer, setCaseOfficer] = useState('')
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
  // and down again on "Back". Optional fields (regulation, note, follow-up actions)
  // don't count, so the ring can reach 100% without them.
  const fields = [
    title.trim(),
    occurredAt,
    image,
    discipline,
    phase,
    probability,
    consequence,
    causeAnswer,
    solution,
    caseOfficer,
  ]
  const totalSteps = 3
  const done = fields.filter(Boolean).length + completedBefore[step]
  const progress = Math.round((done / (fields.length + totalSteps)) * 100)

  // What the case ends up with, for the confirmation screen.
  const rootCause =
    causeAnswer === 'yes'
      ? placeholderCause
      : causeAnswer === 'change'
        ? causeCategory === 'Other'
          ? `Other: ${otherCause.trim()}`
          : causeCategory
        : 'Not known yet'
  const chosenSolution =
    solution === 'own'
      ? ownSolution.trim()
      : (placeholderSolutions.find((item) => item.id === solution)?.title ?? '')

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

  function handleDetailsNext(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // the browser already checked the dropdowns
    if (!probability || !consequence) {
      setRiskError('Choose a square in the risk matrix.')
      return
    }
    setStep('action')
  }

  function handleSubmitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // the browser already checked the required choices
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
        <>
          <p className="workspace-intro">
            Tell us where in the project the deviation belongs and how serious it is.
          </p>

          <form className="image-flow-form" onSubmit={handleDetailsNext}>
            <div className="login-field">
              <label htmlFor="image-flow-discipline">Discipline</label>
              <select
                id="image-flow-discipline"
                required
                value={discipline}
                onChange={(event) => setDiscipline(event.target.value)}
              >
                <option value="" disabled>
                  Choose discipline
                </option>
                {disciplines.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </div>

            <div className="login-field">
              <label htmlFor="image-flow-phase">Design phase</label>
              <select
                id="image-flow-phase"
                required
                value={phase}
                onChange={(event) => setPhase(event.target.value)}
              >
                <option value="" disabled>
                  Choose phase
                </option>
                {phases.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </div>

            <fieldset className="image-flow-risk">
              <legend>
                Risk matrix <span className="image-flow-required" aria-hidden="true">*</span>
              </legend>
              <p className="image-flow-hint">
                Click one square. It sets probability and consequence at the same time.
              </p>

              <RiskMatrix
                probability={probability}
                consequence={consequence}
                onChoose={(p, c) => {
                  setProbability(p)
                  setConsequence(c)
                  setRiskError('')
                }}
              />

              <p className="image-flow-hint">↑ Probability · Consequence →</p>

              {probability && consequence && (
                <p className="image-flow-risk-chosen" role="status">
                  Selected: Probability {probability} × Consequence {consequence}
                </p>
              )}
              {riskError && (
                <p className="image-flow-error" role="alert">
                  {riskError}
                </p>
              )}
            </fieldset>

            <div className="login-field">
              <label htmlFor="image-flow-regulation">Regulation deviated from (optional)</label>
              <input
                id="image-flow-regulation"
                type="text"
                placeholder="e.g. TEK17 §12-9"
                value={regulation}
                onChange={(event) => setRegulation(event.target.value)}
              />
            </div>

            <div className="login-field">
              <label htmlFor="image-flow-note">Additional note (optional)</label>
              <textarea
                id="image-flow-note"
                rows={3}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>

            <button className="primary-button image-flow-next" type="submit">
              Next
            </button>
          </form>
        </>
      )}

      {step === 'action' && (
        <>
          <p className="workspace-intro">
            Confirm the root cause and choose how the deviation will be solved.
          </p>

          <form className="image-flow-form" onSubmit={handleSubmitReport}>
            {/* 1. Root cause: suggested, then confirmed, changed or left open. */}
            <fieldset className="image-flow-group">
              <legend>
                Root cause <span className="image-flow-required" aria-hidden="true">*</span>
              </legend>
              <p className="image-flow-suggestion">
                <span className="image-flow-suggested">Suggested</span> {placeholderCause}
              </p>
              <p className="image-flow-hint">Is this the cause?</p>

              <div className="image-flow-pills">
                {causeAnswers.map((answer) => (
                  <label className="image-flow-pill" key={answer.value}>
                    <input
                      type="radio"
                      name="image-flow-cause-answer"
                      value={answer.value}
                      required
                      checked={causeAnswer === answer.value}
                      onChange={() => setCauseAnswer(answer.value)}
                    />
                    <span>{answer.label}</span>
                  </label>
                ))}
              </div>

              {causeAnswer === 'change' && (
                <div className="login-field">
                  <label htmlFor="image-flow-cause-category">Main cause</label>
                  <select
                    id="image-flow-cause-category"
                    required
                    value={causeCategory}
                    onChange={(event) => setCauseCategory(event.target.value)}
                  >
                    <option value="" disabled>
                      Choose main cause
                    </option>
                    {causeCategories.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </div>
              )}

              {causeAnswer === 'change' && causeCategory === 'Other' && (
                <div className="login-field">
                  <label htmlFor="image-flow-other-cause">Describe the cause</label>
                  <input
                    id="image-flow-other-cause"
                    type="text"
                    required
                    maxLength={200}
                    placeholder="What caused the deviation?"
                    value={otherCause}
                    onChange={(event) => setOtherCause(event.target.value)}
                  />
                </div>
              )}
            </fieldset>

            {/* 2. Solution: pick a suggestion from similar cases, or write your own. */}
            <fieldset className="image-flow-group">
              <legend>
                Solution <span className="image-flow-required" aria-hidden="true">*</span>
              </legend>
              <p className="image-flow-hint">
                Suggestions from similar deviations. Choose the one you will try.
              </p>

              <div className="image-flow-options">
                {placeholderSolutions.map((item) => (
                  <label className="image-flow-option" key={item.id}>
                    <input
                      type="radio"
                      name="image-flow-solution"
                      value={item.id}
                      required
                      checked={solution === item.id}
                      onChange={() => setSolution(item.id)}
                    />
                    <span className="image-flow-option-copy">
                      <strong>{item.title}</strong>
                      <span>{item.detail}</span>
                    </span>
                  </label>
                ))}

                <label className="image-flow-option">
                  <input
                    type="radio"
                    name="image-flow-solution"
                    value="own"
                    required
                    checked={solution === 'own'}
                    onChange={() => setSolution('own')}
                  />
                  <span className="image-flow-option-copy">
                    <strong>None of these</strong>
                    <span>Describe your own solution.</span>
                  </span>
                </label>
              </div>

              {solution === 'own' && (
                <div className="login-field">
                  <label htmlFor="image-flow-own-solution">Your solution</label>
                  <textarea
                    id="image-flow-own-solution"
                    rows={3}
                    required
                    value={ownSolution}
                    onChange={(event) => setOwnSolution(event.target.value)}
                  />
                </div>
              )}
            </fieldset>

            {/* 3. Case officer: who follows the case up. */}
            <div className="login-field">
              <label htmlFor="image-flow-case-officer">Case officer</label>
              <select
                id="image-flow-case-officer"
                required
                value={caseOfficer}
                onChange={(event) => setCaseOfficer(event.target.value)}
              >
                <option value="" disabled>
                  Choose case officer
                </option>
                {people.map((person) => (
                  <option key={person}>{person}</option>
                ))}
              </select>
            </div>

            {/* 4. Follow-up actions (optional): who does what, by when. */}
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
              Submit report
            </button>
          </form>
        </>
      )}

      {step === 'done' && (
        <>
          <p className="image-flow-thanks-note">
            Your deviation is saved in the experience bank and used to warn about similar
            risks in your next projects.
          </p>

          <dl className="image-flow-summary">
            <dt>Title</dt>
            <dd>{title}</dd>
            <dt>Discipline</dt>
            <dd>
              {discipline} · {phase}
            </dd>
            <dt>Risk</dt>
            <dd>
              Probability {probability} × Consequence {consequence}
            </dd>
            <dt>Root cause</dt>
            <dd>{rootCause}</dd>
            <dt>Solution</dt>
            <dd>{chosenSolution}</dd>
            <dt>Case officer</dt>
            <dd>{caseOfficer}</dd>
            {actions.length > 0 && (
              <>
                <dt>Follow-up actions</dt>
                <dd>{actions.length}</dd>
              </>
            )}
          </dl>

          {/* TEMPORARY: the follow-up ("did the solution work?", ISO 9001 clause 10.2 c/d)
              needs saved cases in the backend. Until then this is only a note. */}
          <p className="image-flow-hint">
            You can update the case later to say whether the solution worked.
          </p>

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

/** Score 0–4 from the two levels: low = green, middle = yellow, high = red. */
function riskColour(probability: string, consequence: string) {
  const score = levels.indexOf(probability) + levels.indexOf(consequence)
  return score <= 1 ? 'low' : score === 2 ? 'medium' : 'high'
}

type RiskMatrixProps = {
  probability: string
  consequence: string
  onChoose: (probability: string, consequence: string) => void
}

/** 3×3 risk matrix: one click sets probability (rows) and consequence (columns). */
function RiskMatrix({ probability, consequence, onChoose }: RiskMatrixProps) {
  const rows = [...levels].reverse() // High at the top, like a normal risk matrix

  return (
    <div className="risk-matrix">
      {rows.map((rowLevel) => (
        <div className="risk-matrix-row" key={rowLevel}>
          <span className="risk-matrix-label">{rowLevel}</span>
          {levels.map((colLevel) => {
            const selected = probability === rowLevel && consequence === colLevel
            return (
              <button
                key={colLevel}
                type="button"
                className="risk-matrix-cell"
                data-risk={riskColour(rowLevel, colLevel)}
                aria-pressed={selected}
                aria-label={`Probability ${rowLevel}, consequence ${colLevel}`}
                onClick={() => onChoose(rowLevel, colLevel)}
              />
            )
          })}
        </div>
      ))}

      <div className="risk-matrix-row">
        <span className="risk-matrix-label" />
        {levels.map((colLevel) => (
          <span className="risk-matrix-label risk-matrix-col" key={colLevel}>
            {colLevel}
          </span>
        ))}
      </div>
    </div>
  )
}