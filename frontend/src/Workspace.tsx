import { useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  ApiError,
  getDeviations,
  getSiteSpot,
  getProjects,
  type Deviation,
  type Project,
  type SiteSpot,
  type User,
} from './api'
import ManualReport from './ManualReport'
import QrScanner from './QrScanner'
import './Workspace.css'

type WorkspaceProps = {
  user: User
  onSignOut: () => void
  /** Spot code from a QR link the app was opened with (/scan/<code>). */
  scanCode?: string | null
  /** Called once scanCode has been looked up, whether it was found or not. */
  onScanCodeUsed?: () => void
  /** Leaves this legacy flow for the new desktop home. */
  onExitLegacy?: () => void
}

type ReportsState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'loaded'; deviations: Deviation[] }

type View = 'home' | 'location' | 'scan' | 'manual' | 'reports' | 'solutions'

const headings = {
  location: 'Where did it happen?',
  reports: 'My reports',
  solutions: 'Find a solution',
}

const exampleSolutions = [
  {
    id: 1,
    title: 'Missing safety sign',
    location: 'Fornebu school · Main entrance',
    status: 'Handled',
    resolution: 'The site team installed a replacement sign at the entrance.',
  },
  {
    id: 2,
    title: 'Damaged materials at delivery',
    location: 'Bjørvika tower · Receiving area',
    status: 'Handled',
    resolution: 'The team set the damaged items aside and requested replacements.',
  },
  {
    id: 3,
    title: 'Cable tray clash with piping',
    location: 'Bjørvika tower · Block B, roof',
    status: 'Seen',
    resolution: null,
  },
  {
    id: 4,
    title: 'Insufficient sprinkler coverage',
    location: 'Fornebu school · Block A, 3rd floor',
    status: 'Sent',
    resolution: null,
  },
] as const

const recentReportLimit = 1
const demoReportStatuses: Partial<Record<string, 'Sent' | 'Seen' | 'Handled'>> = {
  'Water leak in basement': 'Sent',
  'Crack in foundation wall': 'Handled',
}

export default function Workspace({
  user,
  onSignOut,
  scanCode,
  onScanCodeUsed,
  onExitLegacy,
}: WorkspaceProps) {
  const [reports, setReports] = useState<ReportsState>({ kind: 'loading' })
  const [projects, setProjects] = useState<Project[]>([])
  const [view, setView] = useState<View>(scanCode ? 'location' : 'home')
  // The QR spot a report is being made from; null for a report entered manually.
  const [spot, setSpot] = useState<SiteSpot | null>(null)
  // Shown on the location screen while a QR link opens, or why it couldn't.
  const [scanNotice, setScanNotice] = useState(scanCode ? 'Opening the QR code…' : '')
  const scanCodeUsed = useEffectEvent(() => onScanCodeUsed?.())
  const [search, setSearch] = useState('')
  const [showAllSolutions, setShowAllSolutions] = useState(false)
  const [reportSearch, setReportSearch] = useState('')
  const [showAllReports, setShowAllReports] = useState(false)
  const profileDialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    let ignore = false

    getDeviations({ reporterId: user.id })
      .then((deviations) => !ignore && setReports({ kind: 'loaded', deviations }))
      .catch(() => !ignore && setReports({ kind: 'error' }))

    return () => {
      ignore = true
    }
  }, [user.id])

  // Opened from a QR link: look the spot up and go straight to its report.
  useEffect(() => {
    if (!scanCode) return

    let ignore = false

    getSiteSpot(scanCode)
      .then((scanned) => {
        if (ignore) return
        setSpot(scanned)
        setScanNotice('')
        setView('manual')
      })
      .catch((error) => {
        if (ignore) return
        setScanNotice(
          error instanceof ApiError && error.status === 404
            ? 'This QR code is not registered in Turnip. Scan another one or enter the location manually.'
            : 'Could not open the QR code. Check your connection, or enter the location manually.',
        )
      })
      .finally(() => {
        if (!ignore) scanCodeUsed()
      })

    return () => {
      ignore = true
    }
  }, [scanCode])

  useEffect(() => {
    if (view !== 'reports') return

    let ignore = false

    getProjects()
      .then((items) => {
        if (!ignore) setProjects(items)
      })
      .catch(() => {
        if (!ignore) setProjects([])
      })

    return () => {
      ignore = true
    }
  }, [view])

  const firstName = user.name.trim().split(/\s+/)[0]
  const initial = user.name.trim().charAt(0).toUpperCase()
  const query = search.trim().toLowerCase()
  const matchingSolutions = exampleSolutions.filter((solution) =>
    [solution.title, solution.location, solution.resolution ?? '']
      .join(' ')
      .toLowerCase()
      .includes(query),
  )
  const visibleSolutions =
    query || showAllSolutions ? matchingSolutions : matchingSolutions.slice(0, 2)
  const solutionsHeading = query
    ? 'Search results'
    : showAllSolutions
      ? 'All examples'
      : 'Popular solutions'

  const reportQuery = reportSearch.trim().toLowerCase()
  const allReports = reports.kind === 'loaded' ? reports.deviations : []
  const matchingReports = allReports.filter((report) =>
    report.title.toLowerCase().includes(reportQuery),
  )
  const visibleReports =
    reportQuery || showAllReports
      ? matchingReports
      : matchingReports.slice(0, recentReportLimit)
  const reportsHeading = reportQuery
    ? 'Search results'
    : showAllReports
      ? 'All reports'
      : 'My recent reports'

  return (
    <div className="workspace">
      <header className="workspace-header">
        <div className="workspace-header-inner">
          <img className="workspace-logo" src="/turnip-logo.webp" alt="Turnip" />

          <div className="workspace-account">
            {onExitLegacy && (
              <button type="button" onClick={onExitLegacy}>
                <span aria-hidden="true">←</span> Leave legacy flow
              </button>
            )}

            <button
              className="workspace-profile-trigger"
              type="button"
              aria-haspopup="dialog"
              onClick={() => profileDialog.current?.showModal()}
            >
              <span className="profile-avatar" aria-hidden="true">{initial}</span>
              <span>{user.name}</span>
            </button>

            <button type="button" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        </div>
      </header>

      <dialog
        ref={profileDialog}
        className="profile-dialog"
        aria-labelledby="profile-title"
      >
        <form method="dialog" className="profile-close">
          <button type="submit" className="text-button" autoFocus>
            Close
          </button>
        </form>

        <div className="profile-avatar profile-avatar-large" aria-hidden="true">
          {initial}
        </div>

        <h2 id="profile-title">{user.name}</h2>

        <dl className="profile-info">
          <dt>Work email</dt>
          <dd>{user.email}</dd>
          <dt>Role</dt>
          <dd>{user.role === 'admin' ? 'Admin' : 'Engineer'}</dd>
        </dl>

        <button
          className="profile-logout"
          type="button"
          onClick={() => {
            profileDialog.current?.close()
            onSignOut()
          }}
        >
          Log out
        </button>
      </dialog>

      {view === 'scan' ? (
        <QrScanner
          onBack={() => setView('location')}
          onSpot={(scanned) => {
            setSpot(scanned)
            setView('manual')
          }}
        />
      ) : view === 'manual' ? (
        <ManualReport
          key={spot?.id ?? 'manual'}
          spot={spot ?? undefined}
          onBack={() => setView('location')}
          onReportSent={(report) => {
            setReports((current) => ({
              kind: 'loaded',
              deviations: [
                report,
                ...(current.kind === 'loaded'
                  ? current.deviations.filter((item) => item.id !== report.id)
                  : []),
              ],
            }))
            setReportSearch('')
          }}
        />
      ) : (
        <main className="workspace-main" aria-labelledby="workspace-title">
          {view !== 'home' && (
            <button
              className="text-button login-back"
              type="button"
              onClick={() => setView('home')}
            >
              <span aria-hidden="true">←</span> Back to home
            </button>
          )}

          <h1 id="workspace-title">
            {view === 'home' ? `Hi, ${firstName}` : headings[view]}
          </h1>

          {view === 'home' && (
            <>
              <p className="workspace-intro">What would you like to do?</p>

              <div className="workspace-actions">
                <button
                  className="workspace-card workspace-card-primary"
                  type="button"
                  onClick={() => setView('location')}
                >
                  <span className="workspace-document" aria-hidden="true">✎</span>
                  <span className="workspace-card-copy">
                    <strong>Report a deviation</strong>
                    <span>Share an issue from the site.</span>
                  </span>
                  <span aria-hidden="true">→</span>
                </button>

                <button
                  className="workspace-card"
                  type="button"
                  onClick={() => setView('reports')}
                >
                  <span className="workspace-document" aria-hidden="true">≡</span>
                  <span className="workspace-card-copy">
                    <strong>My reports</strong>
                    <span>Your reports help others learn.</span>
                  </span>
                  <span aria-hidden="true">→</span>
                </button>

                <button
                  className="workspace-card"
                  type="button"
                  onClick={() => setView('solutions')}
                >
                  <span className="workspace-document" aria-hidden="true">⌕</span>
                  <span className="workspace-card-copy">
                    <strong>Find a solution</strong>
                    <span>See how similar issues were resolved.</span>
                  </span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </>
          )}

          {view === 'location' && (
            <>
              <p className="workspace-intro">
                Choose how to add the location to your report.
              </p>

              {scanNotice && (
                <p className="workspace-scan-notice" role="status">
                  {scanNotice}
                </p>
              )}

              <div className="workspace-actions">
                <button
                  className="workspace-card workspace-card-primary"
                  type="button"
                  onClick={() => {
                    setScanNotice('')
                    setView('scan')
                  }}
                >
                  <span className="workspace-qr" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                    <span />
                  </span>
                  <span className="workspace-card-copy">
                    <strong>Scan QR code</strong>
                    <span>Fill in the project and location from a site QR code.</span>
                  </span>
                  <span aria-hidden="true">→</span>
                </button>

                <button
                  className="workspace-card workspace-card-primary"
                  type="button"
                  onClick={() => {
                    setScanNotice('')
                    setSpot(null)
                    setView('manual')
                  }}
                >
                  <span className="workspace-document" aria-hidden="true">✎</span>
                  <span className="workspace-card-copy">
                    <strong>Enter location manually</strong>
                    <span>Select a project and add an optional location.</span>
                  </span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </>
          )}

          {view === 'reports' && (
            <>
              <p className="workspace-intro">Your reports help others learn.</p>

              {allReports.length > 0 && (
                <div className="login-field">
                  <label htmlFor="report-search">Search your reports</label>
                  <input
                    id="report-search"
                    type="search"
                    value={reportSearch}
                    onChange={(event) => setReportSearch(event.target.value)}
                    placeholder="e.g. water leak"
                  />
                </div>
              )}

              <div className="solutions-heading">
                <h2>{reportsHeading}</h2>

                {!reportQuery && allReports.length > recentReportLimit && (
                  <button
                    className="text-button"
                    type="button"
                    aria-expanded={showAllReports}
                    aria-controls="my-reports-list"
                    onClick={() => setShowAllReports((isOpen) => !isOpen)}
                  >
                    {showAllReports ? 'Show less' : 'See all'}
                  </button>
                )}
              </div>

              <div id="my-reports-list" className="workspace-reports solutions-list">
                {reports.kind === 'loading' && (
                  <p className="workspace-report-empty" role="status">
                    Loading your reports…
                  </p>
                )}

                {reports.kind === 'error' && (
                  <p className="workspace-report-empty" role="alert">
                    Could not load your reports.
                  </p>
                )}

                {reports.kind === 'loaded' && visibleReports.length === 0 && (
                  <p className="workspace-report-empty" role="status">
                    {allReports.length === 0
                      ? "You haven't reported anything yet."
                      : 'No reports match your search.'}
                  </p>
                )}

                {visibleReports.map((report) => {
                  const demoStatus = demoReportStatuses[report.title]
                  const project = projects.find((item) => item.id === report.project_id)
                  const { latitude, longitude } = report

                  const location =
                    report.location?.trim() ||
                    (latitude !== null && longitude !== null
                      ? `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
                      : 'Location not recorded')

                  const description = report.description?.trim()
                  const attachments = report.attachments ?? []
                  const photos = attachments.filter((attachment) => attachment.kind === 'photo')
                  const voiceNote = attachments.find((attachment) => attachment.kind === 'audio')

                  return (
                    <details className="solution-case" key={report.id}>
                      <summary>
                        <span className="solution-case-copy">
                          <strong>{report.title}</strong>
                          <span>
                            {project && `${project.name} · `}
                            {location}
                          </span>
                          <span>
                            Reported on{' '}
                            <time dateTime={report.created_at}>
                              {new Date(report.created_at).toLocaleDateString()}
                            </time>
                          </span>
                        </span>

                        {demoStatus && (
                          <span
                            className="solution-status"
                            data-status={demoStatus.toLowerCase()}
                          >
                            {demoStatus}
                          </span>
                        )}
                      </summary>

                      {description && <p>{description}</p>}

                      {voiceNote && (
                        <audio
                          controls
                          preload="none"
                          src={voiceNote.url}
                          aria-label="Report voice note"
                        />
                      )}

                      {photos.length > 0 && (
                        <ul className="manual-photo-grid" aria-label="Report photos">
                          {photos.map((photo, index) => (
                            <li key={photo.id}>
                              <img src={photo.url} alt={`Report photo ${index + 1}`} />
                            </li>
                          ))}
                        </ul>
                      )}

                      {!description && !voiceNote && photos.length === 0 && (
                        <p>No additional details are available for this report.</p>
                      )}
                    </details>
                  )
                })}
              </div>
            </>
          )}

          {view === 'solutions' && (
            <>
              <p className="workspace-intro">
                Explore reports and see how similar issues were resolved.
              </p>

              <div className="login-field">
                <label htmlFor="solution-search">Search</label>
                <input
                  id="solution-search"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="e.g. safety sign"
                />
              </div>

              <div className="solutions-heading">
                <h2>{solutionsHeading}</h2>

                {!query && (
                  <button
                    className="text-button"
                    type="button"
                    aria-expanded={showAllSolutions}
                    aria-controls="solutions-list"
                    onClick={() => setShowAllSolutions((isOpen) => !isOpen)}
                  >
                    {showAllSolutions ? 'Show less' : 'See all'}
                  </button>
                )}
              </div>

              <div id="solutions-list" className="workspace-reports solutions-list">
                {visibleSolutions.length === 0 ? (
                  <p className="workspace-report-empty" role="status">
                    No examples match your search.
                  </p>
                ) : (
                  visibleSolutions.map((solution) => (
                    <details className="solution-case" key={solution.id}>
                      <summary>
                        <span className="solution-case-copy">
                          <strong>{solution.title}</strong>
                          <span>{solution.location}</span>
                        </span>
                        <span
                          className="solution-status"
                          data-status={solution.status.toLowerCase()}
                        >
                          {solution.status}
                        </span>
                      </summary>
                      <p>
                        {solution.resolution ?? 'A resolution has not been recorded yet.'}
                      </p>
                    </details>
                  ))
                )}
              </div>
            </>
          )}
        </main>
      )}
    </div>
  )
}