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
