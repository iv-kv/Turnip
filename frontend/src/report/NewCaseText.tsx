import '../ImageFlow.css'

type NewCaseTextProps = {
  value: string
  isAnalysing: boolean
  onChange: (value: string) => void
  /** The ✓ button: fill in the suggested title, category and details from the text. */
  onSuggest: () => void
}

// Same limit as a transcript.
const maxLength = 2000

/** The typed description on "New case": a text box with a ✓ that asks for suggestions. */
export default function NewCaseText({ value, isAnalysing, onChange, onSuggest }: NewCaseTextProps) {
  const canSuggest = value.trim() !== '' && !isAnalysing

  return (
    <div className="new-case-text">
      <textarea
        aria-label="Describe what happened"
        rows={6}
        maxLength={maxLength}
        placeholder="What happened, where on site, what is affected and how urgent it is…"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onSuggest}
      />
      <div className="new-case-text-footer">
        <span className="new-case-text-hint">
          {isAnalysing ? 'Preparing suggestions…' : 'Press ✓ to fill in suggestions'}
        </span>
        <button
          className="new-case-text-check"
          type="button"
          disabled={!canSuggest}
          onClick={onSuggest}
          aria-label="Done: suggest title, category and details"
          title="Suggest title, category and details"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </button>
      </div>
    </div>
  )
}