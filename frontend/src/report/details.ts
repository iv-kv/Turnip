// Data for the shared "Add details" step (DetailsStep.tsx). Kept in its own file because
// component files may only export components (otherwise live reload stops working).

/** What "Add details" hands over to the next step of a flow. */
export type CaseDetails = {
  discipline: string
  phase: string
  /** 'Low', 'Medium' or 'High' ('' until chosen in the risk matrix). */
  probability: string
  consequence: string
  regulation: string
  note: string
}

/** Values the system suggests (e.g. from image analysis). The step pre-fills empty fields
 * with them and shows a "Suggested" label until the user picks something else. */
export type DetailSuggestions = Partial<Pick<CaseDetails, 'discipline' | 'phase'>>

export const emptyDetails: CaseDetails = {
  discipline: '',
  phase: '',
  probability: '',
  consequence: '',
  regulation: '',
  note: '',
}

/** Required fields on the step, for the progress ring: discipline, phase, probability,
 * consequence. Regulation and note are optional, so they don't count. */
export const detailFieldCount = 4

/** How many of the required fields are filled in (0 to detailFieldCount). */
export function countFilledDetails(details: CaseDetails) {
  return [details.discipline, details.phase, details.probability, details.consequence].filter(
    Boolean,
  ).length
}

// ---------------------------------------------------------------------------------------
// General details: the step for all categories except design deviations
// (GeneralDetailsStep.tsx). Fields are a first version, to be reviewed with the team.

/** What the general "Add details" step hands over to the next step of a flow. */
export type GeneralDetails = {
  /** 'Low', 'Medium' or 'High' ('' until chosen in the risk matrix). */
  probability: string
  consequence: string
  /** Who or what is involved, e.g. "Supplier X invoice" or "Revit licence server". */
  involved: string
  note: string
}

export const emptyGeneralDetails: GeneralDetails = {
  probability: '',
  consequence: '',
  involved: '',
  note: '',
}

/** Required fields on the general step, for the progress ring: probability and consequence.
 * "Who or what is involved" and the note are optional, so they don't count. */
export const generalDetailFieldCount = 2

/** How many of the required general fields are filled in (0 to generalDetailFieldCount). */
export function countFilledGeneralDetails(details: GeneralDetails) {
  return [details.probability, details.consequence].filter(Boolean).length
}
