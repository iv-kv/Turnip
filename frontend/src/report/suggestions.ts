// What the analysis of an image (or later a voice note) suggests, applied to the shared
// steps: discipline and phase on "Add details", the root cause on "Review and send".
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
  cause: placeholderCause,
  solution: null,
  similar_cases: [],
}

/** The discipline and phase from a suggestion, for the "Suggested" labels on Add details. */
export function detailSuggestionsOf(suggestion: Suggestion): DetailSuggestions {
  return {
    ...(suggestion.discipline && { discipline: suggestion.discipline }),
    ...(suggestion.phase && { phase: suggestion.phase }),
  }
}

/** True while the user hasn't written a root cause of their own. */
function causeIsOpen(draft: ReportDraft) {
  return draft.action.causeSuggested || draft.action.cause.trim() === ''
}

/**
 * Fills in what the analysis suggests: discipline and phase where nothing is chosen yet,
 * and the root cause while the user hasn't written their own.
 */
export function applySuggestion(draft: ReportDraft, suggestion: Suggestion): ReportDraft {
  const cause = suggestion.cause ?? ''
  return {
    ...draft,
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
 * replaced): discipline and phase that still have the suggested value, and the root cause
 * while it is still the suggestion. What the user chose or wrote stays.
 */
export function withoutSuggestion(draft: ReportDraft, suggested: DetailSuggestions): ReportDraft {
  const { discipline, phase } = draft.details
  return {
    ...draft,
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
