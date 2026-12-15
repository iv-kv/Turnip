import { useEffect, useRef, useState, type ReactNode } from 'react'
import CaseActionForm from './CaseActionForm'
import CaseDetailsForm from './CaseDetailsForm'
import CaseHeader from './CaseHeader'
import CaseSummary from './CaseSummary'
import GeneralDetailsForm from './GeneralDetailsForm'
import { categoryOptions, type CaseCategory } from './categories'
import type { DetailSuggestions } from './details'
import { describePosition } from './location'
import { describeRisk, disciplineOptions, labelOf, phaseOptions } from './options'
import {
  savedInvolved,
  isDesignReport,
  reportProgress,
  savedDetails,
  type ReportDraft,
} from './reportDraft'
import type { ReportSource } from './sources'
import { toCreateInput, useCaseSubmit, type CaseUpload } from './submitCase'
import '../ImageFlow.css'

export type ReportStep = 'details' | 'action' | 'done'

const headings: Record<ReportStep, string> = {
  details: 'Add details',
  action: 'Review and send',
  done: 'Report sent',
}

type ReportStepsProps = {
  step: ReportStep
  onStepChange: (step: ReportStep) => void
  /** Back from "Add details": to the flow's own last step (image, or the transcript). */
  onBackFromDetails: () => void

  /** The shared answers. Kept by the flow, so nothing is lost when going back to its steps. */
  draft: ReportDraft
  onDraftChange: (draft: ReportDraft) => void

  category: CaseCategory | ''
  /** When given, "Add details" asks for the category (for flows that don't ask earlier). */
  onCategoryChange?: (category: CaseCategory) => void
  /** True while that category is the suggested one: shows a "Suggested" label. */
  categorySuggested?: boolean
  /** Suggested discipline and phase, shown with a "Suggested" label on the design details. */
  suggestions?: DetailSuggestions

  /** What the flow's own steps collected, saved with the case. */
  fields: {
    projectId: number | null
    title: string
    occurredAt: string
    source?: ReportSource
    /** What happened in the reporter's words, e.g. the voice transcript. */
    description?: string
    notes?: string[]
  }
  /** Files to upload after the case is created (e.g. the image). */
  uploads: CaseUpload[]
  /** Places from earlier reports on the same project, suggested for "Where on site". */
  placeSuggestions: string[]

  /** The flow's own part of the review (e.g. thumbnail, title, date), and how to edit it. */
  reviewStart: ReactNode
  onEditStart: () => void
  editStartLabel: string

  /** The flow's own required fields and steps, for the progress ring. */
  ownFilled: number
  ownTotal: number
  ownSteps: number

  /** "Back to home" on the confirmation screen. */
  onFinish: () => void
}

/**
 * The steps every report goes through after its first screen(s), shared by the image and
 * voice flow: "Add details" (design or general details, depending on the category),
 * "Review and send" (summary with Edit links, root cause, case officer, follow-up actions;
 * the solution is added later on the report page) and "Report sent".
 */
export default function ReportSteps({
  step,
  onStepChange,
  onBackFromDetails,
  draft,
  onDraftChange,
  category,
  onCategoryChange,
  categorySuggested = false,
  suggestions,
  fields,
  uploads,
  placeSuggestions,
  reviewStart,
  onEditStart,
  editStartLabel,
  ownFilled,
  ownTotal,
  ownSteps,
  onFinish,
}: ReportStepsProps) {
  const [caseNumber, setCaseNumber] = useState<string | null>(null)
  const { submit, isSending, error: submitError } = useCaseSubmit()
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Move focus to the heading on each new screen, so screen readers announce it.
  useEffect(() => {
    headingRef.current?.focus()
  }, [step])

  const isDesign = isDesignReport(category)
  const details = savedDetails(draft, category)
  const completedSteps = ownSteps + (step === 'details' ? 0 : step === 'action' ? 1 : 2)
  const percent = reportProgress({
    ownFilled,
    ownTotal,
    ownSteps,
    completedSteps,
    draft,
    category,
  })

  function update(change: Partial<ReportDraft>) {
    onDraftChange({ ...draft, ...change })
  }

  async function submitCase() {
    if (!fields.projectId) return
    const input = toCreateInput({
      projectId: fields.projectId,
      title: fields.title,
      occurredAt: fields.occurredAt,
      location: draft.site.place,
      latitude: draft.site.latitude,
      longitude: draft.site.longitude,
      source: fields.source,
      description: fields.description,
      category,
      involved: savedInvolved(draft, category),
      notes: fields.notes,
      details,
      action: draft.action,
    })
    const saved = await submit(input, uploads)
    if (saved) {
      setCaseNumber(saved.case_number)
      onStepChange('done')
    }
  }

  const onBack =
    step === 'details'
      ? onBackFromDetails
      : step === 'action'
        ? () => onStepChange('details')
        : undefined

  return (
    <main className="workspace-main image-flow" aria-labelledby="report-steps-title">
      <CaseHeader onBack={onBack} percent={percent} caseNumber={caseNumber} />

      <h1 id="report-steps-title" ref={headingRef} tabIndex={-1}>
        {headings[step]}
      </h1>

      {step === 'details' && (
        <>
          {onCategoryChange && (
            <fieldset className="image-flow-category image-flow-category-details">
              <legend>
                Category
                {categorySuggested && <span className="image-flow-suggested">Suggested</span>}
              </legend>
              <div className="image-flow-pills">
                {categoryOptions.map((option) => (
                  <label className="image-flow-pill" key={option.value}>
                    <input
                      type="radio"
                      name="report-steps-category"
                      value={option.value}
                      checked={category === option.value}
                      onChange={() => onCategoryChange(option.value)}
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {isDesign ? (
            <CaseDetailsForm
              value={draft.details}
              onChange={(value) => update({ details: value })}
              site={draft.site}
              onSiteChange={(site) => update({ site })}
              placeSuggestions={placeSuggestions}
              suggestions={suggestions}
              onNext={() => onStepChange('action')}
            />
          ) : (
            <GeneralDetailsForm
              value={draft.generalDetails}
              onChange={(value) => update({ generalDetails: value })}
              site={draft.site}
              onSiteChange={(site) => update({ site })}
              placeSuggestions={placeSuggestions}
              suggestions={suggestions}
              onNext={() => onStepChange('action')}
            />
          )}
        </>
      )}

      {step === 'action' && (
        <>
          {/* Compact summary of the earlier steps, each with a link back to change it. */}
          <section className="image-flow-review" aria-label="Your report">
            <div className="image-flow-review-section">
              {reviewStart}
              <button
                className="text-button"
                type="button"
                aria-label={editStartLabel}
                onClick={onEditStart}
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
                      {labelOf(disciplineOptions, draft.details.discipline)} ·{' '}
                      {labelOf(phaseOptions, draft.details.phase)}
                    </dd>
                  </>
                )}
                {draft.site.place.trim() && (
                  <>
                    <dt>Where on site</dt>
                    <dd>{draft.site.place}</dd>
                  </>
                )}
                {describePosition(draft.site) && (
                  <>
                    <dt>Position</dt>
                    <dd>{describePosition(draft.site)}</dd>
                  </>
                )}
                {details.probability && details.consequence && (
                  <>
                    <dt>Urgency</dt>
                    <dd>{describeRisk(details.probability, details.consequence)}</dd>
                  </>
                )}
                {isDesign && draft.details.regulation.trim() && (
                  <>
                    <dt>Regulation</dt>
                    <dd>{draft.details.regulation}</dd>
                  </>
                )}
                {details.note.trim() && (
                  <>
                    <dt>Note</dt>
                    <dd>{details.note}</dd>
                  </>
                )}
              </dl>
              <button
                className="text-button"
                type="button"
                aria-label="Edit details"
                onClick={() => onStepChange('details')}
              >
                Edit
              </button>
            </div>
          </section>

          <CaseActionForm
            value={draft.action}
            onChange={(value) => update({ action: value })}
            onSubmit={submitCase}
            isSubmitting={isSending}
            submitError={submitError}
          />
        </>
      )}

      {step === 'done' && (
        <CaseSummary
          title={fields.title}
          details={details}
          action={draft.action}
          onExit={onFinish}
        />
      )}
    </main>
  )
}