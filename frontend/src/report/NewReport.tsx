import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  analyseImage,
  analyseText,
  transcribeVoiceNote,
  type Deviation,
  type Suggestion,
} from '../api'
import CaseHeader from './CaseHeader'
import { categoryLabel, categoryOptions, type CaseCategory } from './categories'
import { useProjects } from './data'
import type { DetailSuggestions } from './details'
import { earlierPlaces } from './location'
import NewCaseImages, { ImagePreview, type PickedImage } from './NewCaseImages'
import NewCaseVoice from './NewCaseVoice'
import { photoAccept, photoProblem } from './photoCheck'
import ProjectPicker from './ProjectPicker'
import {
  emptyReportDraft,
  formatOccurredAt,
  reportProgress,
  type ReportDraft,
} from './reportDraft'
import ReportSteps, { type ReportStep } from './ReportSteps'
import {
  applySuggestion,
  detailSuggestionsOf,
  placeholderSuggestion,
  withoutSuggestion,
} from './suggestions'
import '../ImageFlow.css'

type NewReportProps = {
  /** The user's reports and the cases assigned to them, newest first: the project of the
   * newest is pre-selected, and their places are suggested for "Where on site". */
  earlierReports: Deviation[]
  /** Back from "New case" (to the home page). Nothing is kept. */
  onExit: () => void
  /** "Back to home" on the confirmation screen. */
  onFinish: () => void
}

/** "New case", then the shared steps (Add details, Review and send, Report sent). */
type Step = 'start' | ReportStep

/** A report starts from images or from a voice note (one of them). */
type Mode = 'image' | 'voice'

// Most images on one report. Keep in sync with the backend's attachment limit per deviation.
const maxImages = 5

// Required fields on "New case": the image or voice note, title, category, date.
// (The project is pre-selected, so it isn't counted.)
const ownTotal = 4

// How much of a long transcript to show in the review summary.
const reviewTranscriptLength = 200

/** The current local time in the format a datetime-local input uses: "2026-12-08T14:05". */
function localNow() {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return (
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` +
    `T${pad(now.getHours())}:${pad(now.getMinutes())}`
  )
}

/** The file extension the transcription service expects for a recording. */
function audioExtension(clip: Blob) {
  const type = clip.type.split(';')[0].trim().toLowerCase()
  return ({ 'audio/webm': 'webm', 'audio/mp4': 'mp4', 'audio/ogg': 'ogg' } as Record<string, string>)[
    type
  ]
}

/**
 * A new report. "New case" collects the project (pre-selected), an image or a voice note,
 * the title and category (both suggested from the image or transcript) and the date.
 * The details (incl. where on site and urgency) and "Review and send" are the shared
 * ReportSteps.
 * The rule for suggestions: what the user chose or typed is never overwritten, and
 * suggestions from an image or recording that was removed are taken away again.
 */
export default function NewReport({ earlierReports, onExit, onFinish }: NewReportProps) {
  const [step, setStep] = useState<Step>('start')
  // The project of the newest case is usually the one the user is working on.
  const [projectId, setProjectId] = useState<number | null>(
    earlierReports[0]?.project_id ?? null,
  )
  const [mode, setMode] = useState<Mode | null>(null)
  const [occurredAt, setOccurredAt] = useState(localNow)

  const [title, setTitle] = useState('')
  const [titleSuggested, setTitleSuggested] = useState(false)
  const [category, setCategory] = useState<CaseCategory | ''>('')
  const [categorySuggested, setCategorySuggested] = useState(false)
  const [isAnalysing, setIsAnalysing] = useState(false)

  // Images
  const [images, setImages] = useState<PickedImage[]>([])
  const [markingId, setMarkingId] = useState<number | null>(null)
  const [mediaError, setMediaError] = useState('')

  // Voice note (the recording itself is not saved, only the transcript)
  const [recording, setRecording] = useState<Blob | null>(null)
  const [isRecorderBusy, setIsRecorderBusy] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [transcriptionFailed, setTranscriptionFailed] = useState(false)
  const [keptEditedTranscript, setKeptEditedTranscript] = useState(false)

  // The answers on the shared steps, kept here so going back loses nothing.
  const [draft, setDraft] = useState<ReportDraft>(emptyReportDraft)
  // Discipline and phase suggested by the analysis (empty until something is analysed).
  const [detailSuggestions, setDetailSuggestions] = useState<DetailSuggestions>({})

  const headingRef = useRef<HTMLHeadingElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const nextImageId = useRef(1)
  // Counters, so only the answer for the latest image / recording is used.
  const analysisRun = useRef(0)
  const transcriptionRun = useRef(0)
  const transcriptEdited = useRef(false)
  // The transcript that was analysed last.
  const analysedText = useRef('')
  // The latest values, for answers that arrive after an await (updated after each render).
  const latest = useRef({ title, titleSuggested, category, categorySuggested, detailSuggestions })
  useEffect(() => {
    latest.current = { title, titleSuggested, category, categorySuggested, detailSuggestions }
  })

  const projects = useProjects()
  const projectName = Array.isArray(projects)
    ? projects.find((project) => project.id === projectId)?.name
    : undefined

  // Move focus to the heading when "New case" opens, so screen readers announce it.
  useEffect(() => {
    if (step === 'start') headingRef.current?.focus()
  }, [step])

  // Stop waiting for answers when the report is closed.
  useEffect(() => {
    const analyses = analysisRun
    const transcriptions = transcriptionRun
    return () => {
      analyses.current++
      transcriptions.current++
    }
  }, [])

  const hasMedia = mode === 'image' ? images.length > 0 : mode === 'voice' && transcript.trim() !== ''
  const ownFilled = [hasMedia, title.trim(), category, occurredAt].filter(Boolean).length
  const isMostRecentProject = projectId !== null && projectId === earlierReports[0]?.project_id

  // ------------------------------------------------------------------------------------
  // Suggestions

  /** Takes away the values that were suggested and not changed. What the user typed stays. */
  function clearSuggestions() {
    const current = latest.current
    if (current.titleSuggested) {
      setTitle('')
      setTitleSuggested(false)
    }
    if (current.categorySuggested) {
      setCategory('')
      setCategorySuggested(false)
    }
    setDraft((draftNow) => withoutSuggestion(draftNow, current.detailSuggestions))
    setDetailSuggestions({})
  }

  /** Cancels a running analysis and its suggestions (the image or recording was removed). */
  function stopAnalysis() {
    analysisRun.current++
    setIsAnalysing(false)
    analysedText.current = ''
    clearSuggestions()
  }

  /** Clears old suggestions and asks the backend for new ones. No match or an error: the
   * placeholder suggestion (TEMPORARY, see suggestions.ts). */
  async function suggestFrom(analyse: () => Promise<Suggestion | null>) {
    const keepOwnTitle = latest.current.title.trim() !== '' && !latest.current.titleSuggested
    const keepOwnCategory = latest.current.category !== '' && !latest.current.categorySuggested
    clearSuggestions()

    const run = ++analysisRun.current
    setIsAnalysing(true)
    const result = await analyse().catch(() => null)
    if (run !== analysisRun.current) return // replaced, removed or closed meanwhile
    setIsAnalysing(false)

    const suggestion = result ?? placeholderSuggestion
    if (!keepOwnTitle && suggestion.title) {
      setTitle(suggestion.title.trim().slice(0, 200))
      setTitleSuggested(true)
    }
    if (!keepOwnCategory && suggestion.category) {
      setCategory(suggestion.category)
      setCategorySuggested(true)
    }
    setDetailSuggestions(detailSuggestionsOf(suggestion))
    setDraft((draftNow) => applySuggestion(draftNow, suggestion))
  }

  /** The transcript was edited after it was analysed: update the suggested details (not the
   * title or category, which the user can already see and change). */
  async function refreshDetailSuggestions(text: string) {
    analysedText.current = text
    const run = ++analysisRun.current
    const previous = latest.current.detailSuggestions
    const result = await analyseText(text).catch(() => null)
    if (run !== analysisRun.current) return
    const suggestion = result ?? placeholderSuggestion
    setDetailSuggestions(detailSuggestionsOf(suggestion))
    setDraft((draftNow) => applySuggestion(withoutSuggestion(draftNow, previous), suggestion))
  }

  // ------------------------------------------------------------------------------------
  // Images

  async function pickImages(input: HTMLInputElement) {
    const files = Array.from(input.files ?? [])
    input.value = '' // so choosing the same file again still triggers onChange
    if (files.length === 0) return

    const room = maxImages - images.length
    const added: PickedImage[] = []
    const problems: string[] = []

    for (const file of files.slice(0, room)) {
      const problem = await photoProblem(file)
      if (problem) {
        problems.push(files.length > 1 ? `${file.name}: ${problem}` : problem)
      } else {
        added.push({ id: nextImageId.current++, file, original: null })
      }
    }
    if (files.length > room) {
      problems.push(`You can add up to ${maxImages} images. The rest were not added.`)
    }
    setMediaError(problems.join(' '))
    if (added.length === 0) return

    const wasEmpty = images.length === 0
    setMode('image')
    setImages((current) => [...current, ...added])

    // Only the first image is analysed: more images don't change the suggestions.
    if (wasEmpty) {
      const first = added[0].file
      void suggestFrom(() => analyseImage(first, first.name || 'image.jpg'))
    }
  }

  function removeImage(id: number) {
    const index = images.findIndex((item) => item.id === id)
    const rest = images.filter((item) => item.id !== id)
    setImages(rest)
    setMediaError('')
    if (markingId === id) setMarkingId(null)

    if (rest.length === 0) {
      stopAnalysis()
      setMode(null) // back to the two tiles
    } else if (index === 0) {
      // The suggestions came from the first image: start again from the new first one.
      const next = rest[0].original ?? rest[0].file
      void suggestFrom(() => analyseImage(next, next.name || 'image.jpg'))
    }
  }

  function updateImage(id: number, change: (item: PickedImage) => PickedImage) {
    setImages((current) => current.map((item) => (item.id === id ? change(item) : item)))
  }

  // ------------------------------------------------------------------------------------
  // Voice note

  async function transcribe(clip: Blob) {
    const run = ++transcriptionRun.current
    setIsTranscribing(true)
    setTranscriptionFailed(false)
    setKeptEditedTranscript(false)

    try {
      const extension = audioExtension(clip)
      if (!extension) throw new Error('Unsupported audio format')
      const { text } = await transcribeVoiceNote(clip, `voice-note.${extension}`)
      if (run !== transcriptionRun.current) return

      const result = text.trim().slice(0, 2000)
      if (!result) throw new Error('Empty transcription')
      if (transcriptEdited.current) {
        setKeptEditedTranscript(true)
        return
      }
      setTranscript(result)
      analysedText.current = result
      void suggestFrom(() => analyseText(result))
    } catch {
      if (run === transcriptionRun.current) setTranscriptionFailed(true)
    } finally {
      if (run === transcriptionRun.current) setIsTranscribing(false)
    }
  }

  function changeRecording(clip: Blob | null) {
    transcriptionRun.current++
    setRecording(clip)
    setTranscriptionFailed(false)
    setKeptEditedTranscript(false)
    setIsTranscribing(false)
    if (!transcriptEdited.current) {
      setTranscript('')
      stopAnalysis() // the suggestions belonged to the old recording
    }
    if (clip) void transcribe(clip)
  }

  function resetVoice() {
    transcriptionRun.current++
    transcriptEdited.current = false
    setRecording(null)
    setTranscript('')
    setIsTranscribing(false)
    setTranscriptionFailed(false)
    setKeptEditedTranscript(false)
  }

  // ------------------------------------------------------------------------------------
  // Switching between image and voice note (one of them per report)

  function chooseImages() {
    setMediaError('')
    if (mode === 'voice') {
      resetVoice()
      stopAnalysis()
      setMode(null)
    }
    fileInput.current?.click()
  }

  function chooseVoice() {
    setMediaError('')
    if (mode === 'image') {
      setImages([])
      setMarkingId(null)
      stopAnalysis()
    }
    setMode('voice')
  }

  /** Switches straight to the other one. Removes the images or voice note (asks first if there is one). */
  function switchMode() {
    const hasContent = mode === 'image' ? images.length > 0 : recording !== null || transcript.trim() !== ''
    if (mode === 'image') chooseVoice()
    else chooseImages()
  }

  function handleNext(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // the browser already checked the project, title and category
    if (!hasMedia) {
      setMediaError(
        mode === 'voice' ? 'Record a voice note, or type what happened.' : 'Add an image or a voice note.',
      )
      return
    }
    const text = transcript.trim()
    if (mode === 'voice' && text !== analysedText.current) void refreshDetailSuggestions(text)
    setStep('details')
  }

  // ------------------------------------------------------------------------------------

  const placeSuggestions = earlierPlaces(earlierReports, projectId)

  if (step !== 'start') {
    const text = transcript.trim()
    const shortTranscript =
      text.length > reviewTranscriptLength ? `${text.slice(0, reviewTranscriptLength)}…` : text

    return (
      <ReportSteps
        step={step}
        onStepChange={setStep}
        onBackFromDetails={() => setStep('start')}
        draft={draft}
        onDraftChange={setDraft}
        category={category}
        suggestions={detailSuggestions}
        fields={{
          projectId,
          title,
          occurredAt,
          description: mode === 'voice' ? text : undefined,
        }}
        uploads={
          mode === 'image'
            ? images.map((item, index) => ({
                file: item.file,
                filename: item.file.name || `image-${index + 1}.jpg`,
              }))
            : []
        }
        placeSuggestions={placeSuggestions}
        reviewStart={
          <>
            {mode === 'image' && images.length > 0 && (
              <div className="image-flow-review-thumbs">
                {images.map((item, index) => (
                  <div className="image-flow-review-thumb" key={item.id}>
                    <ImagePreview file={item.file} label={`Image ${index + 1}`} />
                  </div>
                ))}
              </div>
            )}
            <dl className="image-flow-review-list">
              <dt>Project</dt>
              <dd>{projectName ?? '…'}</dd>
              <dt>Category</dt>
              <dd>{categoryLabel(category)}</dd>
              <dt>Title</dt>
              <dd>{title}</dd>
              <dt>Date and time</dt>
              <dd>{formatOccurredAt(occurredAt)}</dd>
              {mode === 'voice' && shortTranscript && (
                <>
                  <dt>Transcript</dt>
                  <dd>{shortTranscript}</dd>
                </>
              )}
            </dl>
          </>
        }
        onEditStart={() => setStep('start')}
        editStartLabel="Edit project, image or voice note, title, category and date"
        ownFilled={ownFilled}
        ownTotal={ownTotal}
        ownSteps={1}
        onFinish={onFinish}
      />
    )
  }

  return (
    <main className="workspace-main image-flow" aria-labelledby="new-case-title">
      <CaseHeader
        onBack={onExit}
        percent={reportProgress({
          ownFilled,
          ownTotal,
          ownSteps: 1,
          completedSteps: 0,
          draft,
          category,
        })}
      />

      <h1 id="new-case-title" ref={headingRef} tabIndex={-1}>
        New case
      </h1>
      <p className="workspace-intro">
        Add an image or a voice note. Turnip suggests the title, category and details for you.
      </p>

      <input
        ref={fileInput}
        type="file"
        accept={photoAccept}
        multiple
        hidden
        onChange={(event) => void pickImages(event.currentTarget)}
      />

      <form className="image-flow-form" onSubmit={handleNext}>
        <ProjectPicker
          id="new-case-project"
          value={projectId}
          onChange={setProjectId}
          badge={isMostRecentProject && <span className="image-flow-suggested">Most recent</span>}
        />

        <section className="new-case-media" aria-labelledby="new-case-media-title">
          <h2 id="new-case-media-title" className="new-case-media-title">
            {mode !== null && markingId === null && (
            <button
              className="switch-mode-button"
              type="button"
              disabled={isRecorderBusy}
              onClick={switchMode}
            >
              {mode === 'image' ? 'Switch to voice note' : 'Switch to images'}
            </button>
          )}
          </h2>

          {mode === null && (
            <div className="new-case-tiles">
              <button className="workspace-card image-card new-case-tile" type="button" onClick={chooseImages}>
                <span className="workspace-card-copy">
                  <strong>Add an image</strong>
                  <span>A photo, a screenshot or a marked-up drawing. You can pick several.</span>
                </span>
                <span aria-hidden="true">→</span>
              </button>
              <button className="workspace-card image-card new-case-tile" type="button" onClick={chooseVoice}>
                <span className="workspace-card-copy">
                  <strong>Add a voice note</strong>
                  <span>Say what happened and where. Turnip writes it down for you.</span>
                </span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          )}

          {mode === 'image' && (
            <NewCaseImages
              images={images}
              maxImages={maxImages}
              markingId={markingId}
              isAnalysing={isAnalysing}
              onAddMore={() => fileInput.current?.click()}
              onStartMarking={setMarkingId}
              onSaveMarking={(id, marked) => {
                // keep the unmarked version the first time
                updateImage(id, (item) => ({ ...item, file: marked, original: item.original ?? item.file }))
                setMarkingId(null)
              }}
              onCancelMarking={() => setMarkingId(null)}
              onRemoveMarkings={(id) =>
                updateImage(id, (item) => ({ ...item, file: item.original ?? item.file, original: null }))
              }
              onRemove={removeImage}
            />
          )}

          {mode === 'voice' && (
            <NewCaseVoice
              recording={recording}
              transcript={transcript}
              isTranscribing={isTranscribing}
              transcriptionFailed={transcriptionFailed}
              keptEditedTranscript={keptEditedTranscript}
              onRecordingChange={changeRecording}
              onBusyChange={setIsRecorderBusy}
              onTranscriptChange={(value) => {
                transcriptEdited.current = true
                setTranscript(value)
              }}
              onRetry={() => recording && void transcribe(recording)}
            />
          )}

          {isAnalysing && (
            <p className="image-flow-processing" role="status">
              <span className="image-flow-spinner" aria-hidden="true" />
              Preparing suggestions…
            </p>
          )}

          {mediaError && (
            <p className="image-flow-error" role="alert">
              {mediaError}
            </p>
          )}

        </section>

        <div className="login-field">
          <label htmlFor="new-case-title-input">
            Title
            {titleSuggested && <span className="image-flow-suggested">Suggested</span>}
          </label>
          <input
            id="new-case-title-input"
            type="text"
            maxLength={200}
            required
            disabled={isAnalysing}
            placeholder={isAnalysing ? 'Generating title…' : undefined}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value)
              setTitleSuggested(false) // edited: it's the user's own title now
            }}
          />
        </div>

        {/* Category: decides which details step comes next. Suggested from the analysis. */}
        <fieldset className="image-flow-category" disabled={isAnalysing}>
          <legend>
            Category
            {categorySuggested && <span className="image-flow-suggested">Suggested</span>}
          </legend>
          <div className="image-flow-pills">
            {categoryOptions.map((option) => (
              <label className="image-flow-pill" key={option.value}>
                <input
                  type="radio"
                  name="new-case-category"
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
          <label htmlFor="new-case-occurred-at">Date and time</label>
          <input
            id="new-case-occurred-at"
            type="datetime-local"
            required
            value={occurredAt}
            onChange={(event) => setOccurredAt(event.target.value)}
          />
        </div>

        <button
          className="primary-button image-flow-next"
          type="submit"
          disabled={isAnalysing || isTranscribing || isRecorderBusy || markingId !== null}
        >
          Next
        </button>
      </form>
    </main>
  )
}
