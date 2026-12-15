// What the analysis of an image, voice note or typed text suggests, applied to the shared
// steps: discipline, phase and where on site on "Add details", the root cause on
// "Review and send".
// The rule everywhere: the user's own input is never overwritten, and suggestions that
// belonged to a previous image can be taken away again.

import type { Suggestion } from '../api'
import type { DetailSuggestions } from './details'
import { placeholderCause } from './options'
import type { ReportDraft } from './reportDraft'

// TEMPORARY PLACEHOLDER: suggested when the analysis recognises nothing (anything other
// than the demo images and voice scripts) or can't be reached. Remove once real analysis
// exists: it will always return its own suggestion.
export const placeholderSuggestion: Suggestion = {
  title: 'Possible design deviation in drawing',
  category: 'design',
  source: null,
  discipline: 'RIB',
  phase: 'detailed_design',
  probability: null,
  consequence: null,
  regulation: null,
  // No place: a made-up place would look like a real one.
  location: null,
  cause: placeholderCause,
  solution: null,
  similar_cases: [],
}

/** The discipline, phase and place from a suggestion, for the "Suggested" labels on
 * Add details. */
export function detailSuggestionsOf(suggestion: Suggestion): DetailSuggestions {
  const place = suggestion.location?.trim()
  return {
    ...(suggestion.discipline && { discipline: suggestion.discipline }),
    ...(suggestion.phase && { phase: suggestion.phase }),
    ...(place && { place }),
  }
}

/** True while the user hasn't written a root cause of their own. */
function causeIsOpen(draft: ReportDraft) {
  return draft.action.causeSuggested || draft.action.cause.trim() === ''
}

/**
 * Fills in what the analysis suggests: discipline, phase and where on site where nothing
 * is filled in yet, and the root cause while the user hasn't written their own.
 */
export function applySuggestion(draft: ReportDraft, suggestion: Suggestion): ReportDraft {
  const cause = suggestion.cause ?? ''
  const hasOwnPlace = draft.site.place.trim() !== ''
  return {
    ...draft,
    site: hasOwnPlace ? draft.site : { ...draft.site, place: suggestion.location?.trim() ?? '' },
    details: {
      ...draft.details,
      discipline: draft.details.discipline || suggestion.discipline || '',
      phase: draft.details.phase || suggestion.phase || '',
    },
    action: causeIsOpen(draft)
      ? { ...draft.action, cause, causeSuggested: cause !== '', causeAnswer: '' }
      : draft.action,
  }
}

/**
 * Takes away what an earlier suggestion filled in (e.g. when the image is removed or
 * replaced): discipline, phase and place that still have the suggested value, and the
 * root cause while it is still the suggestion. What the user chose or wrote stays.
 */
export function withoutSuggestion(draft: ReportDraft, suggested: DetailSuggestions): ReportDraft {
  const { discipline, phase } = draft.details
  const placeIsSuggested = Boolean(suggested.place) && draft.site.place === suggested.place
  return {
    ...draft,
    site: placeIsSuggested ? { ...draft.site, place: '' } : draft.site,
    details: {
      ...draft.details,
      discipline: discipline === suggested.discipline ? '' : discipline,
      phase: phase === suggested.phase ? '' : phase,
    },
    action: draft.action.causeSuggested
      ? { ...draft.action, cause: '', causeSuggested: false, causeAnswer: '' }
      : draft.action,
  }
}
