import { useEffect, useRef } from 'react'
import './DataNotice.css'

// Frontend-only notice shown once after a user's first sign-up.
// It informs; it does not change what the backend stores.

const RETENTION_DAYS = 30
const CONTACT = 'your Turnip administrator'
// One flag per browser. No email or other personal data is saved here.
const STORAGE_KEY = 'turnip.dataNotice.read'

export function hasReadDataNotice() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'yes'
  } catch {
    return false
  }
}

function markDataNoticeRead() {
  try {
    localStorage.setItem(STORAGE_KEY, 'yes')
  } catch {
    // Private mode or storage off: the notice may show again, which is harmless.
  }
}

type Props = {
  onClose: () => void
}

export default function DataNotice({ onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const node = dialog.current
    if (node && !node.open) node.showModal()
    return () => node?.close()
  }, [])

  function acknowledge() {
    markDataNoticeRead()
    dialog.current?.close()
    onClose()
  }

  return (
    <dialog
      ref={dialog}
      className="data-notice"
      aria-labelledby="data-notice-title"
      aria-describedby="data-notice-intro"
      // The notice needs an explicit "I've read this"; Escape doesn't dismiss it.
      onCancel={(event) => event.preventDefault()}
    >
      <p className="data-notice-eyebrow">Before you start</p>
      <h2 id="data-notice-title">How Turnip uses your data</h2>
      <p id="data-notice-intro" className="data-notice-intro">
        A short overview of what we keep and why.
      </p>

      <dl className="data-notice-list">
        <div>
          <dt>What we store</dt>
          <dd>
            Your name, work email and role, and the reports you submit: text, photos,
            voice notes and their transcripts, and the location you add.
          </dd>
        </div>
        <div>
          <dt>Who sees it</dt>
          <dd>
            People on the same projects and Turnip administrators. Your data is not sold
            or shared outside Turnip.
          </dd>
        </div>
        <div>
          <dt>How long we keep it</dt>
          <dd>{RETENTION_DAYS} days, after which it is made anonymous.</dd>
        </div>
        <div>
          <dt>Questions</dt>
          <dd>
            To see, correct or delete your data, contact {CONTACT}.
          </dd>
        </div>
      </dl>

      <button className="primary-button data-notice-confirm" type="button" onClick={acknowledge} autoFocus>
        I’ve read this
      </button>
    </dialog>
  )
}
