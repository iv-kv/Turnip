// Categories of reported issues, from the example data. Shared so the image flow and the
// voice flow use the same list. The category decides which details step comes next:
// design deviations (the main interest, ~60% of cases) get the full design details,
// all other categories get the general details step.
// It is chosen on the first screen of a new report, suggested from the image or voice note.

export type CaseCategory = 'design' | 'process' | 'commercial' | 'it' | 'hse' | 'unspecified'

export const categoryOptions: { value: CaseCategory; label: string }[] = [
  { value: 'design', label: 'Design deviation' },
  { value: 'process', label: 'Process / communication' },
  { value: 'commercial', label: 'Commercial' },
  { value: 'it', label: 'IT / tools' },
  { value: 'hse', label: 'HSE / conduct' },
  { value: 'unspecified', label: 'Unspecified' },
]

/** True for the categories that go through the design details step. */
export function isDesignCategory(category: CaseCategory | '') {
  return category === 'design'
}

/** The label shown to the user, e.g. "IT / tools". */
export function categoryLabel(category: CaseCategory | '') {
  return categoryOptions.find((option) => option.value === category)?.label ?? ''
}

/** What is sent to the backend: "Unspecified" is saved as no category. */
export function savedCategory(category: CaseCategory | '') {
  return category && category !== 'unspecified' ? category : undefined
}
