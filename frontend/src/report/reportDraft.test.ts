// The shared steps: which details are saved for each category.
import { describe, expect, it } from 'vitest'
import { emptyGeneralDetails } from './details'
import { emptySitePlace } from './location'
import {
  emptyReportDraft,
  isDesignReport,
  savedDetails,
  savedInvolved,
  type ReportDraft,
} from './reportDraft'

const draft: ReportDraft = {
  details: {
    discipline: 'ARK',
    phase: 'concept',
    probability: 1,
    consequence: 2,
    regulation: '',
    note: 'design note',
  },
  generalDetails: { ...emptyGeneralDetails, probability: 3, consequence: 3, involved: 'Supplier X', note: 'general note' },
  site: emptySitePlace,
  action: { ...emptyReportDraft.action, causeAnswer: 'yes', caseOfficerId: 4 },
}

describe('savedDetails and savedInvolved', () => {
  it('a design report saves the design details and nothing as involved', () => {
    expect(savedDetails(draft, 'design')).toBe(draft.details)
    expect(savedInvolved(draft, 'design')).toBeUndefined()
  })

  it('a report without a category yet counts as design', () => {
    expect(isDesignReport('')).toBe(true)
    expect(savedDetails(draft, '')).toBe(draft.details)
  })

  it('other categories save the general details, without discipline or phase', () => {
    expect(savedDetails(draft, 'commercial')).toEqual({
      discipline: '',
      phase: '',
      probability: 3,
      consequence: 3,
      regulation: '',
      note: 'general note',
    })
    expect(savedInvolved(draft, 'commercial')).toBe('Supplier X')
  })
})
