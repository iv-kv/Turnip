// Data for the category-specific parts of "Add details". Kept in its own file because
// component files may only export components (otherwise live reload stops working).
// The design details themselves (CaseDetails) are in options.ts, shared with the voice flow.

import type { CaseDetails, RiskLevel } from './options'

/** Values the system suggests (e.g. from image analysis). "Add details" shows a
 * "Suggested" label on a field while it still has the suggested value. */
export type DetailSuggestions = Partial<Pick<CaseDetails, 'discipline' | 'phase'>> & {
  /** Where on site, in words. */
  place?: string
}

// ---------------------------------------------------------------------------------------
// General details: the step for all categories except design deviations
// (GeneralDetailsForm.tsx). Fields are a first version, to be reviewed with the team.

/** What the general "Add details" step collects. */
export type GeneralDetails = {
  probability: RiskLevel | null
  consequence: RiskLevel | null
  /** Who or what is involved. No longer asked (written in the note instead); kept so
   * older drafts and tests still fit. */
  involved: string
  note: string
}

export const emptyGeneralDetails: GeneralDetails = {
  probability: null,
  consequence: null,
  involved: '',
  note: '',
}

/** Required fields on the general step, for the progress ring: the urgency (saved as
 * probability and consequence, so it counts as two). Place and note are optional. */
export const generalRequiredFields = 2

/** How many of the required general fields are filled in (0 to generalRequiredFields). */
export function generalDetailsFilled(details: GeneralDetails) {
  return [details.probability, details.consequence].filter(Boolean).length
}

/** Required fields on the design details step: discipline, phase and the urgency (saved as
 * probability and consequence). */
export const designRequiredFields = 4

/**
 * The general details as CaseDetails, so they can be saved with the shared toCreateInput
 * (the backend has no discipline or phase for these categories).
 */
export function generalAsCaseDetails(details: GeneralDetails): CaseDetails {
  return {
    discipline: '',
    phase: '',
    probability: details.probability,
    consequence: details.consequence,
    regulation: '',
    note: details.note,
  }
}