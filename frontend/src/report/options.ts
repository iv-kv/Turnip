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

function levelLabel(level: RiskLevel) {
  return riskLevels.find((item) => item.value === level)?.label ?? String(level)
}

/** "Probability Medium × Consequence High", for summaries. */
export function describeRisk(probability: RiskLevel, consequence: RiskLevel) {
  return `Probability ${levelLabel(probability)} × Consequence ${levelLabel(consequence)}`
}

export type CauseCategory = 'coordination' | 'regulation' | 'input_data' | 'modelling' | 'other'

// Closed list of main causes, so causes can be compared across projects.
export const causeOptions: Option<CauseCategory>[] = [
  { value: 'coordination', label: 'Missing coordination between disciplines' },
  { value: 'regulation', label: 'Regulation misinterpreted' },
  { value: 'input_data', label: 'Wrong or outdated input data' },
  { value: 'modelling', label: 'Modelling or drawing error' },
  { value: 'other', label: 'Other' },
]

// How the user answers the suggested cause. "Not sure yet" avoids forcing a guess,
// which would only add wrong data.
export type CauseAnswer = '' | 'yes' | 'change' | 'unsure'

export const causeAnswers: { value: Exclude<CauseAnswer, ''>; label: string }[] = [
  { value: 'yes', label: 'Yes' },
  { value: 'change', label: 'Change' },
  { value: 'unsure', label: 'Not sure yet' },
]

export type ActionStatus = 'not_started' | 'in_progress' | 'done'

export const actionStatusOptions: Option<ActionStatus>[] = [
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
]

// TEMPORARY PLACEHOLDER: the cause and solutions "suggested" for every case until the
// knowledge bank / AI exists in the backend. Replace with the suggestions the API returns.
export const placeholderCause: CauseCategory = 'coordination'
export const placeholderSolutions = [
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

/** Step "Cause and action": root cause, solution, case officer and follow-up actions. */
export type CaseAction = {
  causeAnswer: CauseAnswer
  causeCategory: CauseCategory | ''
  otherCause: string
  solution: string // id of a placeholder solution, or 'own'
  ownSolution: string
  caseOfficerId: number | null
  actions: FollowUpAction[]
}

export const emptyCaseAction: CaseAction = {
  causeAnswer: '',
  causeCategory: '',
  otherCause: '',
  solution: '',
  ownSolution: '',
  caseOfficerId: null,
  actions: [],
}

/** Required fields filled in on the details step (for the progress ring). */
export function detailsFilled(details: CaseDetails) {
  return [details.discipline, details.phase, details.probability, details.consequence].filter(
    Boolean,
  ).length
}

/** Required fields filled in on the action step (for the progress ring). */
export function actionFilled(action: CaseAction) {
  return [action.causeAnswer, action.solution, action.caseOfficerId].filter(Boolean).length
}

/** Number of required fields on the two shared steps. */
export const sharedRequiredFields = 7

export function labelOf<T extends string>(options: Option<T>[], value: T | '') {
  return options.find((option) => option.value === value)?.label ?? value
}

/** The root cause as text, for summaries. */
export function describeCause(action: CaseAction) {
  if (action.causeAnswer === 'yes') return labelOf(causeOptions, placeholderCause)
  if (action.causeAnswer !== 'change') return 'Not known yet'
  if (action.causeCategory === 'other') return `Other: ${action.otherCause.trim()}`
  return labelOf(causeOptions, action.causeCategory)
}

/** The chosen solution as text: a suggestion's title or the user's own text. */
export function describeSolution(action: CaseAction) {
  if (action.solution === 'own') return action.ownSolution.trim()
  return placeholderSolutions.find((item) => item.id === action.solution)?.title ?? ''
}

export function personName(people: Person[] | null, id: number | null) {
  return people?.find((person) => person.id === id)?.name ?? ''
}
