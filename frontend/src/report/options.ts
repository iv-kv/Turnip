// Choices and form state shared by the image and voice flow (details and action steps).
// The values are the codes the backend stores (see backend/app/models.py);
// the labels are what the user sees.

import type { Person } from '../api'

export type Option<T extends string> = { value: T; label: string }

export type Discipline = 'ARK' | 'RIB' | 'RIV' | 'RIE' | 'RIBr' | 'RIAku' | 'RIG' | 'other'

// Codes follow the role abbreviations in the Turnip intro.
export const disciplineOptions: Option<Discipline>[] = [
  { value: 'ARK', label: 'ARK' },
  { value: 'RIB', label: 'RIB' },
  { value: 'RIV', label: 'RIV' },
  { value: 'RIE', label: 'RIE' },
  { value: 'RIBr', label: 'RIBr' },
  { value: 'RIAku', label: 'RIAku' },
  { value: 'RIG', label: 'RIG' },
  { value: 'other', label: 'Other' },
]

export type DesignPhase = 'concept' | 'preliminary_design' | 'detailed_design' | 'construction'

export const phaseOptions: Option<DesignPhase>[] = [
  { value: 'concept', label: 'Concept' },
  { value: 'preliminary_design', label: 'Preliminary design' },
  { value: 'detailed_design', label: 'Detailed design' },
  { value: 'construction', label: 'Construction' },
]

/** Risk matrix level: 1 = low, 2 = medium, 3 = high. */
export type RiskLevel = 1 | 2 | 3

export const riskLevels: { value: RiskLevel; label: string }[] = [
  { value: 1, label: 'Low' },
  { value: 2, label: 'Medium' },
  { value: 3, label: 'High' },
]

/** What has to happen next. Replaces the risk matrix on "Add details". */
export type Urgency = 'later' | 'soon' | 'stop'

export const urgencyOptions: { value: Urgency; label: string; hint: string }[] = [
  {
    value: 'later',
    label: 'Log for later',
    hint: 'Safe to keep working. Review it at the next team meeting.',
  },
  {
    value: 'soon',
    label: 'Fix soon',
    hint: 'Work can continue with caution, but it needs a fix today.',
  },
  {
    value: 'stop',
    label: 'Stop & escalate',
    hint: 'Unsafe to continue. Needs a supervisor right away.',
  },
]

/** How each urgency is saved: the backend still stores probability × consequence. */
export function urgencyRisk(urgency: Urgency): { probability: RiskLevel; consequence: RiskLevel } {
  const level: RiskLevel = urgency === 'later' ? 1 : urgency === 'soon' ? 2 : 3
  return { probability: level, consequence: level }
}

/** The urgency of saved risk levels. Older reports (any square of the old 3×3 matrix) are
 * grouped by score, like the matrix colours: 2–3 low, 4 medium, 5–6 high. */
export function urgencyOf(probability: RiskLevel, consequence: RiskLevel): Urgency {
  const score = probability + consequence
  return score <= 3 ? 'later' : score === 4 ? 'soon' : 'stop'
}

/** "Fix soon", for summaries and the report page. */
export function describeRisk(probability: RiskLevel, consequence: RiskLevel) {
  const urgency = urgencyOf(probability, consequence)
  return urgencyOptions.find((option) => option.value === urgency)?.label ?? ''
}

export type CauseCategory = 'coordination' | 'regulation' | 'input_data' | 'modelling' | 'other'

// Closed list of main causes. No longer asked: the root cause is now free text (saved as
// cause_note), because there are too many kinds of errors to classify well. Kept only to
// show the cause of older cases on the report page.
export const causeOptions: Option<CauseCategory>[] = [
  { value: 'coordination', label: 'Missing coordination between disciplines' },
  { value: 'regulation', label: 'Regulation misinterpreted' },
  { value: 'input_data', label: 'Wrong or outdated input data' },
  { value: 'modelling', label: 'Modelling or drawing error' },
  { value: 'other', label: 'Other' },
]

// How the user answers the suggested cause (optional). Skipping counts as "Not sure yet",
// which avoids forcing a guess that would only add wrong data. To change the cause, the
// user edits the text instead.
export type CauseAnswer = '' | 'yes' | 'unsure'

export const causeAnswers: { value: Exclude<CauseAnswer, ''>; label: string }[] = [
  { value: 'yes', label: 'Yes' },
  { value: 'unsure', label: 'Not sure yet' },
]

export type ActionStatus = 'not_started' | 'in_progress' | 'done'

export const actionStatusOptions: Option<ActionStatus>[] = [
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
]

// TEMPORARY PLACEHOLDER: the root cause suggested when the analysis recognises nothing
// (see placeholderSuggestion in suggestions.ts).
// (Placeholder solutions are in solutions.ts, for the report page.)
export const placeholderCause =
  "A change in one discipline's model was not carried into the other disciplines' models."

/** Step "Add details": where the deviation belongs and how serious it is. */
export type CaseDetails = {
  discipline: Discipline | ''
  phase: DesignPhase | ''
  probability: RiskLevel | null
  consequence: RiskLevel | null
  regulation: string
  note: string
}

export const emptyCaseDetails: CaseDetails = {
  discipline: '',
  phase: '',
  probability: null,
  consequence: null,
  regulation: '',
  note: '',
}

export type FollowUpAction = {
  /** Only to keep React keys stable while editing; not sent to the backend. */
  key: number
  description: string
  ownerId: number | null
  deadline: string // "YYYY-MM-DD" or ""
  status: ActionStatus
}

/** Step "Review and send": root cause, case officer and follow-up actions. */
export type CaseAction = {
  /** The root cause in words. Starts as the suggestion, like the title. */
  cause: string
  /** True while `cause` is still the unedited suggestion. */
  causeSuggested: boolean
  /** Answer to "Is this the cause?", only asked while the cause is the suggestion. */
  causeAnswer: CauseAnswer
  caseOfficerId: number | null
  actions: FollowUpAction[]
}

// The root cause starts empty. The image and voice flow fill it in with the suggestion
// from the analysis (see suggestions.ts), so it's easy to notice and keep.
export const emptyCaseAction: CaseAction = {
  cause: '',
  causeSuggested: false,
  causeAnswer: '',
  caseOfficerId: null,
  actions: [],
}

/** Required fields filled in on the details step (for the progress ring). */
export function detailsFilled(details: CaseDetails) {
  return [details.discipline, details.phase, details.probability, details.consequence].filter(
    Boolean,
  ).length
}

/** Number of required fields on the two shared steps: four details and the case officer.
 * (The root cause is optional.) */
export const sharedRequiredFields = 5

export function labelOf<T extends string>(options: Option<T>[], value: T | '') {
  return options.find((option) => option.value === value)?.label ?? value
}

/**
 * The root cause that is saved, or undefined when it is not known yet:
 * - "Not sure yet" saves nothing;
 * - the suggestion is only saved when the user answered "Yes" (skipping = not sure yet);
 * - a cause the user wrote or edited is saved as it is (an emptied field saves nothing).
 */
export function savedCause(action: CaseAction) {
  if (action.causeAnswer === 'unsure') return undefined
  if (action.causeSuggested && action.causeAnswer !== 'yes') return undefined
  return action.cause.trim() || undefined
}

/** The root cause as text, for summaries. */
export function describeCause(action: CaseAction) {
  return savedCause(action) ?? 'Not known yet'
}

export function personName(people: Person[] | null, id: number | null) {
  return people?.find((person) => person.id === id)?.name ?? ''
}
