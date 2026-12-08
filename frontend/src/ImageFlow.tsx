import { useEffect, useRef, useState, type FormEvent } from 'react'
import './ImageFlow.css'

type ImageFlowProps = {
  /** Leaves the flow (back to the screen it was opened from). Nothing is kept. */
  onExit: () => void
}

type Step = 'image' | 'details'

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
 * discipline, design phase, severity (probability × consequence), regulation and a note.
 * Nothing is sent to the server yet: everything lives in this component's state.
 */
export default function ImageFlow({ onExit }: ImageFlowProps) {
  const [step, setStep] = useState<Step>('image')
  const [title, setTitle] = useState('')
  const [occurredAt, setOccurredAt] = useState(localNow)
  const [image, setImage] = useState<File | null>(null)
  const [imageError, setImageError] = useState('')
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

  const headingRef = useRef<HTMLHeadingElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const processingTimer = useRef<number | undefined>(undefined)

  // Move focus to the heading on each new screen, so screen readers announce it.
  useEffect(() => {
    headingRef.current?.focus()
  }, [step])

  // Stop a running analysis if the user leaves the flow.
  useEffect(() => () => window.clearTimeout(processingTimer.current), [])

  // The ring counts filled-in fields plus completed steps, so it goes up on "Next"
  // and down again on "Back". Step 1 has 3 fields; step 2 has 4 required fields
  // (regulation and note are optional, so the ring can reach 100% without them).
  // Completed steps: step 1 when on step 2 (step 2 itself completes on submit, later).
  const fields = [title.trim(), occurredAt, image, discipline, phase, probability, consequence]
  const totalSteps = 2
  const completedSteps = step === 'details' ? 1 : 0
  const done = fields.filter(Boolean).length + completedSteps
  const progress = Math.round((done / (fields.length + totalSteps)) * 100)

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
    // TODO: go to step 4 (action) once it exists
  }

  return (
    <main className="workspace-main image-flow" aria-labelledby="image-flow-title">
      <div className="image-flow-top">
        <button
          className="text-button login-back"
          type="button"
          onClick={() => (step === 'details' ? setStep('image') : onExit())}
        >
          <span aria-hidden="true">←</span> Back
        </button>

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
        {step === 'image' ? 'Add an image' : 'Add details'}
      </h1>

      {step === 'image' ? (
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

              {image ? (
                <div className="image-flow-preview">
                  <ImagePreview file={image} />
                  {isProcessing && (
                    <p className="image-flow-processing" role="status">
                      <span className="image-flow-spinner" aria-hidden="true" />
                      Analysing image and generating a title…
                    </p>
                  )}
                  <button className="text-button" type="button" onClick={removeImage}>
                    Remove image
                  </button>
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
              disabled={isProcessing}
            >
              Next
            </button>
          </form>
        </>
      ) : (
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