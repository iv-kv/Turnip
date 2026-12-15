// Applying and taking away what the analysis of an image or voice note suggests.
import { describe, expect, it } from 'vitest'
import type { Suggestion } from '../api'
import { emptyReportDraft, type ReportDraft } from './reportDraft'
import {
  applySuggestion,
  detailSuggestionsOf,
  placeholderSuggestion,
  withoutSuggestion,
} from './suggestions'

const suggestion: Suggestion = {
  title: 'Ventilation duct clashes with door studs',
  category: 'design',
  source: 'own_observation',
  discipline: 'RIV',
  phase: 'detailed_design',
  probability: 3,
  consequence: 2,
  regulation: null,
  location: 'Level 4, door opening in ARK wall',
  cause: 'The door opening was added after the duct was routed.',
  solution: 'Reroute the duct above the door header.',
  similar_cases: [],
}

// Nothing filled in yet, no root cause.
const empty: ReportDraft = emptyReportDraft

function withOwn(change: { discipline?: 'ARK'; cause?: string }): ReportDraft {
  return {
    ...empty,
    details: { ...empty.details, discipline: change.discipline ?? '' },
    action: { ...empty.action, cause: change.cause ?? '' },
  }
}

describe('applySuggestion', () => {
  it('fills in discipline, phase and the root cause', () => {
    const draft = applySuggestion(empty, suggestion)

    expect(draft.details.discipline).toBe('RIV')
    expect(draft.details.phase).toBe('detailed_design')
    expect(draft.action.cause).toBe(suggestion.cause)
    expect(draft.action.causeSuggested).toBe(true)
  })

  it('fills in where on site', () => {
    const draft = applySuggestion(empty, suggestion)

    expect(draft.site.place).toBe('Level 4, door opening in ARK wall')
    expect(detailSuggestionsOf(suggestion).place).toBe('Level 4, door opening in ARK wall')
  })

  it('keeps a place the user typed', () => {
    const typed: ReportDraft = { ...empty, site: { ...empty.site, place: 'Stairwell B' } }

    expect(applySuggestion(typed, suggestion).site.place).toBe('Stairwell B')
  })

  it('leaves the place empty when nothing is suggested', () => {
    expect(applySuggestion(empty, placeholderSuggestion).site.place).toBe('')
    expect(applySuggestion(empty, { ...suggestion, location: undefined }).site.place).toBe('')
  })

  it("keeps what the user chose or wrote", () => {
    const draft = applySuggestion(withOwn({ discipline: 'ARK', cause: 'My own cause' }), suggestion)

    expect(draft.details.discipline).toBe('ARK')
    expect(draft.details.phase).toBe('detailed_design') // still empty, so suggested
    expect(draft.action.cause).toBe('My own cause')
    expect(draft.action.causeSuggested).toBe(false)
  })

  it('the placeholder suggestion (nothing recognised) fills in the same way', () => {
    const draft = applySuggestion(empty, placeholderSuggestion)

    expect(draft.details.discipline).toBe(placeholderSuggestion.discipline)
    expect(draft.details.phase).toBe(placeholderSuggestion.phase)
    expect(draft.action.cause).toBe(placeholderSuggestion.cause)
    expect(draft.action.causeSuggested).toBe(true)
  })

  it('does not suggest risk or regulation', () => {
    const draft = applySuggestion(empty, { ...suggestion, regulation: 'TEK17 § 11-12' })

    expect(draft.details.probability).toBeNull()
    expect(draft.details.consequence).toBeNull()
    expect(draft.details.regulation).toBe('')
  })
})

describe('withoutSuggestion', () => {
  it('takes away suggested values that were not changed', () => {
    const suggested = applySuggestion(empty, suggestion)
    const draft = withoutSuggestion(suggested, detailSuggestionsOf(suggestion))

    expect(draft.details.discipline).toBe('')
    expect(draft.details.phase).toBe('')
    expect(draft.site.place).toBe('')
    expect(draft.action.cause).toBe('')
    expect(draft.action.causeSuggested).toBe(false)
  })

  it('keeps a place the user changed', () => {
    const suggested = applySuggestion(empty, suggestion)
    const changed: ReportDraft = { ...suggested, site: { ...suggested.site, place: 'Level 4, axis C' } }

    expect(withoutSuggestion(changed, detailSuggestionsOf(suggestion)).site.place).toBe('Level 4, axis C')
  })

  it('keeps what the user changed', () => {
    const suggested = applySuggestion(empty, suggestion)
    const changed: ReportDraft = {
      ...suggested,
      details: { ...suggested.details, discipline: 'ARK' },
      action: { ...suggested.action, cause: 'My own cause', causeSuggested: false },
    }
    const draft = withoutSuggestion(changed, detailSuggestionsOf(suggestion))

    expect(draft.details.discipline).toBe('ARK')
    expect(draft.details.phase).toBe('') // unchanged suggestion: taken away
    expect(draft.action.cause).toBe('My own cause')
  })
})
