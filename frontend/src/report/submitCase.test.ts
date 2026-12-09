// What the image and voice flows send to POST /api/deviations.
import { describe, expect, it } from 'vitest'
import { emptyCaseAction, emptyCaseDetails, placeholderCause, type CaseAction } from './options'
import { toCreateInput } from './submitCase'

const base = {
  projectId: 7,
  title: 'Wrong beam dimension',
  occurredAt: '2026-12-09T13:05:00Z',
  details: emptyCaseDetails,
  action: emptyCaseAction,
}

// As after the analysis: the root cause is the (unchanged) suggestion.
const suggestedCause = { cause: placeholderCause, causeSuggested: true }

function withAction(change: Partial<CaseAction>) {
  return toCreateInput({ ...base, action: { ...emptyCaseAction, ...suggestedCause, ...change } })
}

describe('toCreateInput', () => {
  it('maps a filled-in design report to the API fields', () => {
    const input = toCreateInput({
      ...base,
      title: '  Wrong beam dimension  ',
      source: 'colleague',
      description: 'Beam B12 is 300 mm, should be 400 mm',
      notes: ['From the voice note', '  '],
      category: 'design',
      details: {
        discipline: 'RIB',
        phase: 'detailed_design',
        probability: 2,
        consequence: 3,
        regulation: ' TEK17 § 12-2 ',
        note: 'Seen on drawing A-101',
      },
      action: {
        ...emptyCaseAction,
        ...suggestedCause,
        causeAnswer: 'yes',
        caseOfficerId: 4,
        actions: [
          { key: 1, description: ' Update drawing ', ownerId: 4, deadline: '', status: 'not_started' },
        ],
      },
    })

    expect(input).toEqual({
      project_id: 7,
      title: 'Wrong beam dimension',
      description: 'Beam B12 is 300 mm, should be 400 mm',
      // The flow's own notes and the details note, blank ones left out.
      additional_note: 'From the voice note\n\nSeen on drawing A-101',
      source: 'colleague',
      category: 'design',
      involved: undefined,
      occurred_at: '2026-12-09T13:05:00.000Z',
      discipline: 'RIB',
      phase: 'detailed_design',
      probability: 2,
      consequence: 3,
      regulation: 'TEK17 § 12-2',
      cause_note: placeholderCause, // "Yes" confirms the suggested cause
      case_officer_id: 4,
      actions: [{ description: 'Update drawing', owner_id: 4, deadline: null, status: 'not_started' }],
    })
  })

  it('leaves out what was not filled in', () => {
    const input = toCreateInput({ ...base, description: '   ', category: '', occurredAt: '' })

    expect(input.description).toBeUndefined()
    expect(input.additional_note).toBeUndefined()
    expect(input.category).toBeUndefined()
    expect(input.occurred_at).toBeUndefined()
    expect(input.discipline).toBeUndefined()
    expect(input.probability).toBeUndefined()
    expect(input.case_officer_id).toBeUndefined()
    expect(input.actions).toEqual([])
  })

  it('sends the category and who or what is involved', () => {
    const input = toCreateInput({ ...base, category: 'it', involved: ' Revit licence server ' })

    expect(input.category).toBe('it')
    expect(input.involved).toBe('Revit licence server')
  })

  it('sends a cause the user wrote, trimmed, and no cause category', () => {
    const input = withAction({ cause: ' Duct routed before the door was added ', causeSuggested: false })

    expect(input.cause_note).toBe('Duct routed before the door was added')
    expect(input.cause_category).toBeUndefined()
  })

  it('does not save the suggested cause unless confirmed with "Yes"', () => {
    expect(withAction({}).cause_note).toBeUndefined() // skipped = not sure yet
    expect(withAction({ causeAnswer: 'unsure' }).cause_note).toBeUndefined()
    expect(withAction({ causeAnswer: 'yes' }).cause_note).toBe(placeholderCause)
  })

  it('saves no cause when the field was emptied', () => {
    expect(withAction({ cause: '   ', causeSuggested: false }).cause_note).toBeUndefined()
  })
})
