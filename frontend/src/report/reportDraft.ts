// The part of a report that both flows (image and voice) fill in the same way:
// details (design or general, depending on the category) and the action step.
// Kept in its own file because component files may only export components.

import { categoryLabel, isDesignCategory, type CaseCategory } from './categories'
import {
  designRequiredFields,
  emptyGeneralDetails,
  generalAsCaseDetails,
  generalDetailsFilled,
  generalRequiredFields,
  type GeneralDetails,
} from './details'
import {
  detailsFilled,
  emptyCaseAction,
  emptyCaseDetails,
  type CaseAction,
  type CaseDetails,
} from './options'

/** What the shared steps collect. Design and general details are kept separately, so
 * switching category loses nothing; only the details of the current category are used. */
export type ReportDraft = {
  details: CaseDetails
  generalDetails: GeneralDetails
  action: CaseAction
}

export const emptyReportDraft: ReportDraft = {
  details: emptyCaseDetails,
  generalDetails: emptyGeneralDetails,
  action: emptyCaseAction,
}

/** Design deviations get the design details; so does a report without a category yet. */
export function isDesignReport(category: CaseCategory | '') {
  return category === '' || isDesignCategory(category)
}

/** The details that are saved: the design details, or the general details in the same shape. */
export function savedDetails(draft: ReportDraft, category: CaseCategory | ''): CaseDetails {
  return isDesignReport(category) ? draft.details : generalAsCaseDetails(draft.generalDetails)
}

/**
 * Extra lines for the additional note. The backend has no category field yet, so
 * non-design categories are saved in the note.
 * TODO: send the category as its own field once the backend has a column for it.
 */
export function categoryNotes(draft: ReportDraft, category: CaseCategory | ''): string[] {
  if (isDesignReport(category)) return []
  const involved = draft.generalDetails.involved.trim()
  return [`Category: ${categoryLabel(category)}`, involved ? `Involved: ${involved}` : '']
}

// Required on the action step in these flows: the cause answer and the case officer.
// (The solution is added later, on the report page.)
const actionRequiredFields = 2

type ProgressInput = {
  /** Required fields the flow's own steps have filled in, and how many there are. */
  ownFilled: number
  ownTotal: number
  /** How many own steps the flow has before the shared ones (image: 1, voice: 2). */
  ownSteps: number
  /** Steps completed so far, counting the flow's own steps. */
  completedSteps: number
  draft: ReportDraft
  category: CaseCategory | ''
}

/**
 * Percentage for the progress ring: required fields plus completed steps. Optional fields
 * (regulation, notes, follow-up actions) don't count, so the ring can reach 100% without them.
 */
export function reportProgress({
  ownFilled,
  ownTotal,
  ownSteps,
  completedSteps,
  draft,
  category,
}: ProgressInput) {
  const design = isDesignReport(category)
  const filled =
    ownFilled +
    (design ? detailsFilled(draft.details) : generalDetailsFilled(draft.generalDetails)) +
    [draft.action.causeAnswer, draft.action.caseOfficerId].filter(Boolean).length +
    completedSteps
  const total =
    ownTotal +
    (design ? designRequiredFields : generalRequiredFields) +
    actionRequiredFields +
    ownSteps +
    2 // the shared details and action steps
  return Math.round((filled / total) * 100)
}

/** "9 Dec 2026, 14:05" for summaries. */
export function formatOccurredAt(occurredAt: string) {
  const date = new Date(occurredAt)
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}