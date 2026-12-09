import { useRef, useState } from 'react'
import {
  createDeviation,
  uploadDeviationAttachment,
  type CreateDeviationInput,
  type Deviation,
} from '../api'
import type { CaseCategory } from './categories'
import {
  placeholderCause,
  type CaseAction,
  type CaseDetails,
  type CauseCategory,
} from './options'
import type { ReportSource } from './sources'

/** A file to attach to the case after it is created. */
export type CaseUpload = { file: Blob; filename: string }

type CaseFields = {
  projectId: number
  title: string
  /** When it happened, as a local "YYYY-MM-DDTHH:mm" or an ISO 8601 string. */
  occurredAt: string
  source?: ReportSource
  category?: CaseCategory | ''
  /** Who or what is involved (categories other than design). */
  involved?: string
  /** What happened in the reporter's words, e.g. the voice note transcript. */
  description?: string
  /** Notes from the flow's own steps, saved together with the details note. */
  notes?: string[]
  details: CaseDetails
  action: CaseAction
}

/** Text or undefined, so blank fields are left out of the request. */
function text(value: string | undefined) {
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

function causeCategory(action: CaseAction): CauseCategory | undefined {
  if (action.causeAnswer === 'yes') return placeholderCause
  if (action.causeAnswer === 'change' && action.causeCategory) return action.causeCategory
  return undefined // "Not sure yet": the cause is not known
}

/** Turns what the image or voice flow collected into the request for POST /api/deviations. */
export function toCreateInput(fields: CaseFields): CreateDeviationInput {
  const { details, action } = fields
  const occurredAt = new Date(fields.occurredAt)
  const cause = causeCategory(action)
  const notes = [...(fields.notes ?? []), details.note].map((note) => note.trim()).filter(Boolean)

  return {
    project_id: fields.projectId,
    title: fields.title.trim(),
    description: text(fields.description),
    additional_note: notes.length > 0 ? notes.join('\n\n') : undefined,
    source: fields.source,
    category: fields.category || undefined,
    involved: text(fields.involved),
    occurred_at: Number.isNaN(occurredAt.getTime()) ? undefined : occurredAt.toISOString(),
    discipline: details.discipline || undefined,
    phase: details.phase || undefined,
    probability: details.probability ?? undefined,
    consequence: details.consequence ?? undefined,
    regulation: text(details.regulation),
    cause_category: cause,
    cause_note: cause === 'other' ? text(action.otherCause) : undefined,
    case_officer_id: action.caseOfficerId ?? undefined,
    actions: action.actions.map((item) => ({
      description: item.description.trim(),
      owner_id: item.ownerId,
      deadline: item.deadline || null,
      status: item.status,
    })),
  }
}

/**
 * Sends a case: creates it, then uploads its files one by one. If an upload fails,
 * calling submit again only uploads the files that are left (the case is not created twice).
 */
export function useCaseSubmit() {
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState('')
  const saved = useRef<{ deviation: Deviation; remaining: CaseUpload[] } | null>(null)

  async function submit(input: CreateDeviationInput, uploads: CaseUpload[]) {
    if (isSending) return null
    setIsSending(true)
    setError('')

    try {
      saved.current ??= { deviation: await createDeviation(input), remaining: [...uploads] }
      const current = saved.current

      while (current.remaining.length > 0) {
        const { file, filename } = current.remaining[0]
        await uploadDeviationAttachment(current.deviation.id, file, filename)
        current.remaining.shift()
      }
      return current.deviation
    } catch (caught) {
      const detail = caught instanceof Error && caught.message ? ` ${caught.message}` : ''
      setError(
        saved.current
          ? `Case ${saved.current.deviation.case_number} was saved, but a file could not be uploaded.${detail} Try again to finish.`
          : `The case could not be saved.${detail} Try again.`,
      )
      return null
    } finally {
      setIsSending(false)
    }
  }

  return { submit, isSending, error }
}
