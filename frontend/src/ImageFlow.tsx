import ImageAnnotator from './ImageAnnotator'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { analyseImage, type Deviation } from './api'
import CaseHeader from './report/CaseHeader'
import {
  categoryLabel,
  categoryOptions,
  type CaseCategory,
} from './report/categories'
import type { DetailSuggestions } from './report/details'
import type { ReportLocation } from './report/location'
import LocationStep from './report/LocationStep'
import { LocationReviewRows, LocationSummary } from './report/LocationSummary'
import {
  emptyReportDraft,
  formatOccurredAt,
  reportProgress,
  type ReportDraft,
} from './report/reportDraft'
import ReportSteps, { type ReportStep } from './report/ReportSteps'
import {
  applySuggestion,
  detailSuggestionsOf,
  placeholderSuggestion,
  withoutSuggestion,
} from './report/suggestions'
import './ImageFlow.css'
import { photoAccept, photoProblem } from './report/photoCheck'

type ImageFlowProps = {
  /** Project and place chosen on the location screen. Can be changed from the first step. */
  location: ReportLocation
  /** The user's earlier reports, for place suggestions when changing the location. */
  earlierReports: Deviation[]
  /** Back from the first step (to the screen it was opened from). Nothing is kept. */
  onExit: () => void
  /** "Back to home" on the confirmation screen. */
  onFinish: () => void
}

/** The image flow's own step, then the steps shared with the voice flow. */
type Step = 'image' | ReportStep

/** One added image. `original` keeps the unmarked version so markings can be removed. */
type PickedImage = { id: number; file: File; original: File | null }

// Most images on one report. Keep in sync with the backend's attachment limit per deviation.
const maxImages = 5

// Required fields on the image step: at least one image, category, title and date.
const ownTotal = 4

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
 * Logging a case from images: screenshots of an email, letter or message, marked-up
 * drawings or photos (up to maxImages).
 * Only the first step is the image flow's own: images (with markings), category, title
 * and date. The project and place come from the location screen before it. Everything after it (details, review and send, confirmation) is the
 * shared ReportSteps, the same as in the voice flow.
 *
 * Suggestions come from the FIRST image only, so adding more images doesn't change
 * what the user has already seen and accepted.
 */
export default function ImageFlow({ location, earlierReports, onExit, onFinish }: ImageFlowProps) {
  const [step, setStep] = useState<Step>('image')
  const [title, setTitle] = useState('')
  const [occurredAt, setOccurredAt] = useState(localNow)
  const [images, setImages] = useState<PickedImage[]>([])
  const [imageError, setImageError] = useState('')
  // The image whose markings editor is open, if any.
  const [markingId, setMarkingId] = useState<number | null>(null)
  // True while the image analysis runs after the first image is added.
  const [isProcessing, setIsProcessing] = useState(false)
  // True while the title is the generated suggestion; false once the user edits it.
  const [titleSuggested, setTitleSuggested] = useState(false)
  // Category: decides which details step comes next. Suggested after the image analysis.
  const [category, setCategory] = useState<CaseCategory | ''>('')
  const [categorySuggested, setCategorySuggested] = useState(false)
  // Project and place: from the location screen, changeable here without losing the rest.
  const [reportLocation, setReportLocation] = useState(location)
  const [isEditingLocation, setIsEditingLocation] = useState(false)

  // The answers on the shared steps, kept here so going back to the image step loses nothing.
  const [draft, setDraft] = useState<ReportDraft>(emptyReportDraft)
  // Discipline and phase suggested by the image analysis (empty until an image is analysed).
  const [detailSuggestions, setDetailSuggestions] = useState<DetailSuggestions>({})

  const headingRef = useRef<HTMLHeadingElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  // Counts analyses, so only the answer for the latest first image is used.
  const analysisRun = useRef(0)
  // Gives every added image its own id (used as React key and for marking up / removing).
  const nextImageId = useRef(1)

  // Move focus to the heading when the image step opens, so screen readers announce it.
  useEffect(() => {
    if (step === 'image') headingRef.current?.focus()
  }, [step])

  const ownFilled = [title.trim(), occurredAt, images.length > 0, category].filter(Boolean).length
  const markingImage = images.find((item) => item.id === markingId)
  const canAddMore = images.length < maxImages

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
    setImageError(problems.join(' '))
    if (added.length === 0) return

    const wasEmpty = images.length === 0
    setImages((current) => [...current, ...added])

    // Only the first image is analysed: more images don't change the suggestions.
    if (wasEmpty) startAnalysis(added[0].file)
  }

  /** Clears old suggestions and analyses this image. What the user chose themselves stays. */
  function startAnalysis(file: File) {
    const keepOwnTitle = title.trim() !== '' && !titleSuggested
    const keepOwnCategory = category !== '' && !categorySuggested
    clearSuggestions() // suggestions from a previous image don't belong to this one
    void analyse(file, keepOwnTitle, keepOwnCategory)
  }

  /** Asks the backend what the image suggests (on the original image, before markings).
   * No match or an error: the placeholder suggestion (TEMPORARY, see suggestions.ts). */
  async function analyse(file: File, keepOwnTitle: boolean, keepOwnCategory: boolean) {
    const run = ++analysisRun.current
    setIsProcessing(true)
    const result = await analyseImage(file, file.name || 'image.jpg').catch(() => null)
    if (run !== analysisRun.current) return // the first image changed, or it was removed
    setIsProcessing(false)

    const suggestion = result ?? placeholderSuggestion
    if (!keepOwnTitle) {
      setTitle(suggestion.title)
      setTitleSuggested(true)
    }
    if (!keepOwnCategory) {
      setCategory(suggestion.category)
      setCategorySuggested(true)
    }
    setDetailSuggestions(detailSuggestionsOf(suggestion))
    setDraft((current) => applySuggestion(current, suggestion))
  }

  /** Takes away the values that were suggested and not changed. What the user typed stays. */
  function clearSuggestions() {
    if (titleSuggested) {
      setTitle('')
      setTitleSuggested(false)
    }
    if (categorySuggested) {
      setCategory('')
      setCategorySuggested(false)
    }
    setDraft((current) => withoutSuggestion(current, detailSuggestions))
    setDetailSuggestions({})
  }

  function removeImage(id: number) {
    const index = images.findIndex((item) => item.id === id)
    const rest = images.filter((item) => item.id !== id)
    setImages(rest)
    setImageError('')
    if (markingId === id) setMarkingId(null)

    // The suggestions came from the first image: if it's removed, start again from the new first one.
    if (index === 0) {
      analysisRun.current++ // a running analysis belonged to the removed image: ignore its answer
      setIsProcessing(false)
      if (rest.length > 0) {
        const next = rest[0]
        startAnalysis(next.original ?? next.file)
      } else {
        clearSuggestions()
      }
    }
  }

  function updateImage(id: number, change: (item: PickedImage) => PickedImage) {
    setImages((current) => current.map((item) => (item.id === id ? change(item) : item)))
  }

  function handleNext(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // the browser already checked the category and title
    if (images.length === 0) {
      setImageError('Add at least one image.')
      return
    }
    setStep('details')
  }

  if (isEditingLocation) {
    return (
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
    )
  }

  if (step !== 'image') {
    return (
      <ReportSteps
        step={step}
        onStepChange={setStep}
        onBackFromDetails={() => setStep('image')}
        draft={draft}
        onDraftChange={setDraft}
        category={category}
        suggestions={detailSuggestions}
        fields={{
          projectId: reportLocation.projectId,
          title,
          occurredAt,
          location: reportLocation.place,
          latitude: reportLocation.latitude,
          longitude: reportLocation.longitude,
        }}
        uploads={images.map((item, index) => ({
          file: item.file,
          filename: item.file.name || `image-${index + 1}.jpg`,
        }))}
        reviewStart={
          <>
            {images.length > 0 && (
              <div className="image-flow-review-thumbs">
                {images.map((item, index) => (
                  <div className="image-flow-review-thumb" key={item.id}>
                    <ImagePreview file={item.file} label={`Image ${index + 1}`} />
                  </div>
                ))}
              </div>
            )}
            <dl className="image-flow-review-list">
              <dt>Category</dt>
              <dd>{categoryLabel(category)}</dd>
              <dt>Title</dt>
              <dd>{title}</dd>
              <dt>Date and time</dt>
              <dd>{formatOccurredAt(occurredAt)}</dd>
              <LocationReviewRows location={reportLocation} />
            </dl>
          </>
        }
        onEditStart={() => setStep('image')}
        editStartLabel="Edit images, location, category, title and date"
        ownFilled={ownFilled}
        ownTotal={ownTotal}
        ownSteps={1}
        onFinish={onFinish}
      />
    )
  }

  return (
    <main className="workspace-main image-flow" aria-labelledby="image-flow-title">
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

      <h1 id="image-flow-title" ref={headingRef} tabIndex={-1}>
        Add images
      </h1>

      <p className="workspace-intro">
        Add one or more images of the issue (up to {maxImages}). Turnip suggests the category,
        title and details from the first one.
      </p>

      <form className="image-flow-form" onSubmit={handleNext}>
        <LocationSummary location={reportLocation} onChange={() => setIsEditingLocation(true)} />

        {/* Images first: the title is suggested from the first one. */}
        <fieldset className="image-flow-image">
          <legend>
            Images
            {images.length > 0 && (
              <span className="image-flow-count">
                {' '}
                ({images.length} of {maxImages})
              </span>
            )}
          </legend>

          <input
            ref={fileInput}
            type="file"
            accept={photoAccept}
            multiple
            hidden
            onChange={(event) => void pickImages(event.currentTarget)}
          />

          {markingImage ? (
            <ImageAnnotator
              file={markingImage.file}
              onSave={(marked) => {
                // keep the unmarked version the first time
                updateImage(markingImage.id, (item) => ({
                  ...item,
                  file: marked,
                  original: item.original ?? item.file,
                }))
                setMarkingId(null)
              }}
              onCancel={() => setMarkingId(null)}
            />
          ) : images.length > 0 ? (
            <>
              {isProcessing && (
                <p className="image-flow-processing" role="status">
                  <span className="image-flow-spinner" aria-hidden="true" />
                  Analysing the first image and preparing suggestions…
                </p>
              )}

              <ul className="image-flow-gallery">
                {images.map((item, index) => (
                  <li className="image-flow-gallery-item" key={item.id}>
                    <ImagePreview file={item.file} label={`Image ${index + 1}`} />
                    {index === 0 && images.length > 1 && (
                      <span className="image-flow-suggested image-flow-first">
                        Used for suggestions
                      </span>
                    )}
                    <div className="image-flow-image-actions">
                      <button
                        className="text-button"
                        type="button"
                        disabled={isProcessing}
                        onClick={() => setMarkingId(item.id)}
                      >
                        {item.original ? 'Add more markings' : 'Add markings'}
                      </button>
                      {item.original && (
                        <button
                          className="text-button"
                          type="button"
                          onClick={() =>
                            updateImage(item.id, (current) => ({
                              ...current,
                              file: current.original ?? current.file,
                              original: null,
                            }))
                          }
                        >
                          Remove markings
                        </button>
                      )}
                      <button
                        className="text-button"
                        type="button"
                        onClick={() => removeImage(item.id)}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              {canAddMore && (
                <button
                  className="text-button image-flow-add-more"
                  type="button"
                  onClick={() => fileInput.current?.click()}
                >
                  + Add another image
                </button>
              )}
            </>
          ) : (
            <button
              className="workspace-card image-card"
              type="button"
              onClick={() => fileInput.current?.click()}
            >
              <span className="workspace-card-copy">
                <strong>Choose files or screenshots</strong>
                <span>
                  For example an email, a letter, a message or a marked-up drawing. You can
                  pick several at once.
                </span>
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

        {/* Category: decides which details step comes next. Suggested from the first image. */}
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
          disabled={isProcessing || markingId !== null}
        >
          Next
        </button>
      </form>
    </main>
  )
}

/** Shows a picked file without uploading it, and frees the memory when it changes. */
function ImagePreview({ file, label }: { file: File; label?: string }) {
  const imageRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const url = URL.createObjectURL(file)
    if (imageRef.current) imageRef.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  return <img ref={imageRef} alt={`${label ?? 'Selected image'}: ${file.name}`} />
}