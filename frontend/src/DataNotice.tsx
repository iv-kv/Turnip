import { useEffect, useRef } from 'react'
import './DataNotice.css'

// A popup shown after a user's first sign-up that explains how Turnip uses their data.
// Frontend only. For GDPR, the backend does not yet record who has read it, and
// does not yet make data anonymous after 30 days as the notice says.

const RETENTION_DAYS = 30
const CONTACT = 'your Turnip administrator'

// The sections of the notice, in the order they are shown.
const sections = [
  {
    title: 'What we store',
    text:
      'Your name, work email and role, and the reports you submit: text, photos, ' +
      'voice notes and their transcripts, and the location you add.',
  },
  {
    title: 'Who sees it',
    text:
      'People on the same projects and Turnip administrators. ' +
      'Your data is not sold or shared outside Turnip.',
  },
  {
    title: 'How long we keep it',
    text: `${RETENTION_DAYS} days, after which it is made anonymous.`,
  },
  {
    title: 'Questions',
    text: `To see, correct or delete your data, contact ${CONTACT}.`,
  },
]

// --- Remembering that the notice was read ---
// We save one "yes" in the browser, so the notice only shows once per browser.
// No email or other personal data is saved.

const STORAGE_KEY = 'turnip.dataNotice.read'

export function hasReadDataNotice(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'yes'
  } catch {
    // The browser blocks storage (e.g. private mode), so we can't know. Show the notice.
    return false
  }
}

function rememberDataNoticeRead(): void {
  try {
    localStorage.setItem(STORAGE_KEY, 'yes')
  } catch {
    // The browser blocks storage. The notice may show again next time, which is fine.
  }
}

// --- The popup ---

type DataNoticeProps = {
  onClose: () => void
}

export default function DataNotice({ onClose }: DataNoticeProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  // Open the popup when it appears, and close it when it goes away.
  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      dialog.showModal()
    }
    return () => dialog?.close()
  }, [])

  function handleReadClick() {
    rememberDataNoticeRead()
    dialogRef.current?.close()
    onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      className="data-notice"
      aria-labelledby="data-notice-title"
      aria-describedby="data-notice-intro"
      // The user must click "I've read this". Pressing Escape does not close it.
      onCancel={(event) => event.preventDefault()}
    >
      <p className="data-notice-eyebrow">Before you start</p>
      <h2 id="data-notice-title">How Turnip uses your data</h2>
      <p id="data-notice-intro" className="data-notice-intro">
        A short overview of what we keep and why.
      </p>

      <dl className="data-notice-list">
        {sections.map((section) => (
          <div key={section.title}>
            <dt>{section.title}</dt>
            <dd>{section.text}</dd>
          </div>
        ))}
      </dl>

      <button
        className="primary-button data-notice-confirm"
        type="button"
        onClick={handleReadClick}
        autoFocus
      >
        I’ve read this
      </button>
    </dialog>
  )
}
