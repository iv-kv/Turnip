import { useState } from 'react'
import type { CaseStatus } from '../api'

const choices: { value: CaseStatus; label: string; hint: string }[] = [
  { value: 'unresolved', label: 'Unresolved', hint: 'Nobody has looked at it yet' },
  { value: 'assigned', label: 'In progress', hint: 'Someone is looking at it' },
  { value: 'fixed', label: 'Solved', hint: 'The deviation has been fixed' },
  { value: 'closed', label: 'Closed', hint: 'The solution is checked and approved' },
]

type StatusPickerProps = {
  status: CaseStatus
  currentSolution?: string | null
  /** Saves the new status. Rejects with an Error if it could not. */
  onSave: (status: CaseStatus, solution?: string) => Promise<void>
}

/** "Change status" button that opens a choice of statuses. "Solved" asks for an optional solution. */
export default function StatusPicker({ status, currentSolution, onSave }: StatusPickerProps) {
  const [open, setOpen] = useState(false)
  const [choice, setChoice] = useState<CaseStatus>(status)
  const [solution, setSolution] = useState(currentSolution ?? '')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')

  function start() {
    setChoice(status)
    setSolution(currentSolution ?? '')
    setError('')
    setOpen(true)
  }

  async function save() {
    if (isSaving) return
    const text = solution.trim()
    setIsSaving(true)
    setError('')
    try {
      await onSave(choice, choice === 'fixed' && text ? text : undefined)
      setOpen(false)
    } catch (caught) {
      const detail = caught instanceof Error && caught.message ? ` ${caught.message}` : ''
      setError(`The status could not be saved.${detail} Try again.`)
    } finally {
      setIsSaving(false)
    }
  }

  if (!open) {
    return (
      <button type="button" className="report-status-button" onClick={start}>
        Change status
      </button>
    )
  }

  return (
    <div className="report-status-picker">
      <fieldset>
        <legend>Change status</legend>
        <div className="report-status-options">
          {choices.map((item) => (
            <label
              key={item.value}
              className={`report-status-option${choice === item.value ? ' is-selected' : ''}`}
            >
              <input
                type="radio"
                name="report-status"
                value={item.value}
                checked={choice === item.value}
                onChange={() => setChoice(item.value)}
              />
              <span className="report-status-option-label">{item.label}</span>
              <span className="report-status-option-hint">{item.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {choice === 'fixed' && (
        <label className="report-status-solution">
          <span>Describe the solution (optional)</span>
          <textarea
            rows={4}
            maxLength={2000}
            value={solution}
            onChange={(event) => setSolution(event.target.value)}
            placeholder="What was done to fix it?"
          />
        </label>
      )}

      {error && (
        <p className="report-detail-error" role="alert">
          {error}
        </p>
      )}

      <div className="report-status-actions">
        <button type="button" className="primary-button" onClick={save} disabled={isSaving}>
          {isSaving ? 'Saving…' : 'Save status'}
        </button>
        <button
          type="button"
          className="report-status-cancel"
          disabled={isSaving}
          onClick={() => setOpen(false)}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
