import { useState } from 'react'
import type { Person } from '../api'
import { usePeople } from './data'

type CaseOfficerPickerProps = {
  /** Who follows up the case now, if anyone. */
  current: Person | null
  /** Saves the new case officer (null: nobody). Rejects with an Error if it could not. */
  onSave: (caseOfficerId: number | null) => Promise<void>
}

/** For admins on a case's page: choose who follows it up. Saves as soon as someone is picked. */
export default function CaseOfficerPicker({ current, onSave }: CaseOfficerPickerProps) {
  const people = usePeople()
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const isLoaded = Array.isArray(people)

  async function change(value: string) {
    const caseOfficerId = value === '' ? null : Number(value)
    if (caseOfficerId === (current?.id ?? null)) return
    setIsSaving(true)
    setError('')
    try {
      await onSave(caseOfficerId)
    } catch (caught) {
      const detail = caught instanceof Error && caught.message ? ` ${caught.message}` : ''
      setError(`The case officer could not be changed.${detail} Try again.`)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="login-field case-officer-picker">
      <label htmlFor="case-officer-picker">Case officer</label>
      <select
        id="case-officer-picker"
        aria-describedby="case-officer-picker-hint"
        value={current?.id ?? ''}
        disabled={!isLoaded || isSaving}
        onChange={(event) => void change(event.target.value)}
      >
        <option value="">No case officer</option>
        {isLoaded
          ? people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))
          : current && <option value={current.id}>{current.name}</option>}
      </select>
      <p id="case-officer-picker-hint" className="image-flow-hint" role="status">
        {isSaving ? 'Saving…' : 'As admin, you can give this case to someone else.'}
      </p>
      {people === 'error' && (
        <p className="report-detail-error" role="alert">
          Could not load the people. Reload the page to try again.
        </p>
      )}
      {error && (
        <p className="report-detail-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
