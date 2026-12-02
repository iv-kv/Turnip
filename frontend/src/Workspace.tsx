import { useEffect, useState } from 'react'
import { getDeviations, type Deviation, type User } from './api'
import ManualReport from './ManualReport'
import './Workspace.css'

type WorkspaceProps = {
  user: User
  onSignOut: () => void
}

type ReportsState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'loaded'; deviations: Deviation[] }

export default function Workspace({ user, onSignOut }: WorkspaceProps) {
  const [reports, setReports] = useState<ReportsState>({ kind: 'loading' })
  const [showManualReport, setShowManualReport] = useState(false)

  // Load the signed-in user's own reports from the API.
  useEffect(() => {
    let ignore = false
    getDeviations({ reporterId: user.id })
      .then((deviations) => !ignore && setReports({ kind: 'loaded', deviations }))
      .catch(() => !ignore && setReports({ kind: 'error' }))

    return () => {
      ignore = true
    }
  }, [user.id])

  return (
    <div className="workspace">
      <header className="workspace-header">
        <div className="workspace-header-inner">
          <img
            className="workspace-logo"
            src="/turnip-logo.webp"
            alt="Turnip"
          />

          <div className="workspace-account">
            <span className="workspace-avatar" aria-hidden="true">
              {user.name.charAt(0).toUpperCase()}
            </span>
            <span>{user.name}</span>
            <button type="button" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        </div>
      </header>

      {showManualReport ? (
        <ManualReport onBack={() => setShowManualReport(false)} />
      ) : (
        <main className="workspace-main" aria-labelledby="workspace-title">
          <h1 id="workspace-title">Report a deviation</h1>
          <p className="workspace-intro">Choose how to start your report.</p>

          <div className="workspace-actions">
            <button
              className="workspace-card workspace-card-primary"
              type="button"
              disabled
            >
              <span className="workspace-qr" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </span>
              <span className="workspace-card-copy">
                <strong>Scan QR code</strong>
                <span>Scan the on-site QR code to fill in the location.</span>
              </span>
              <span aria-hidden="true">→</span>
            </button>

            <button
              className="workspace-card workspace-card-primary"
              type="button"
              onClick={() => setShowManualReport(true)}
            >
              <span className="workspace-document" aria-hidden="true">≡</span>
              <span className="workspace-card-copy">
                <strong>Report without a QR code</strong>
                <span>Enter the details manually.</span>
              </span>
              <span aria-hidden="true">→</span>
            </button>
          </div>

          <p className="workspace-note">QR scanning is shown for preview.</p>

          <details className="workspace-reports">
            <summary>
              My reports
              {reports.kind === 'loaded' && ` (${reports.deviations.length})`}
            </summary>

            {reports.kind === 'loading' && (
              <p className="workspace-report-empty">Loading your reports…</p>
            )}
            {reports.kind === 'error' && (
              <p className="workspace-report-empty" role="alert">
                Could not load your reports.
              </p>
            )}
            {reports.kind === 'loaded' && reports.deviations.length === 0 && (
              <p className="workspace-report-empty">
                You haven't reported anything yet.
              </p>
            )}
            {reports.kind === 'loaded' &&
              reports.deviations.map((deviation) => (
                <p className="workspace-report-row" key={deviation.id}>
                  <span>{deviation.title}</span>
                  <span className="workspace-report-status">
                    {new Date(deviation.created_at).toLocaleDateString()}
                  </span>
                </p>
              ))}
          </details>
        </main>
      )}
    </div>
  )
}