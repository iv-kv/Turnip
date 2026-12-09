import { useEffect, useRef, useState } from 'react'
import { getDeviations, getProjects, type Deviation, type Project, type User } from './api'
import ImageFlow from './ImageFlow'
import VoiceNoteStep, { type VoiceNoteDraft } from './report/VoiceNoteStep'
import VoiceTranscriptStep, { type VoiceTranscriptResult } from './report/VoiceTranscriptStep'
import ReportDetail from './report/ReportDetail'
import { useToast } from './toast/toastContext'
import './Workspace.css'
import './Home.css'

type HomeProps = {
  user: User
  onSignOut: () => void
  /** Opens the first version of Turnip (phone reports on site). */
  onOpenLegacy: () => void
}

type ReportsState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'loaded'; deviations: Deviation[]; projects: Project[] }

type View =
  | 'home'
  | 'location'
  | 'new'
  | 'image'
  | 'voice'
  | 'voice-transcript'
  | 'profile'
  | 'reports'
  | 'report'

/** Voice note 2 text, kept together with the recording it belongs to. */
type SavedTranscript = VoiceTranscriptResult & { recording: Blob }

// The home page shows the newest reports; "See all" opens the full list, page by page.
const recentLimit = 3
const pageSize = 10

// Shown on the profile until users get real company and discipline fields.
const exampleCompany = 'Turnip Demo AS'
const exampleDiscipline = 'RIB · Structural engineering'

/** Desktop start page for design engineers. */
export default function Home({ user, onSignOut, onOpenLegacy }: HomeProps) {
  const [view, setView] = useState<View>('home')
  const [reports, setReports] = useState<ReportsState>({ kind: 'loading' })
  // Full list of reports: which page is shown (0 = first).
  const [page, setPage] = useState(0)
  // The report opened from a list, and where its Back button returns to.
  const [openReportId, setOpenReportId] = useState<Deviation['id'] | null>(null)
  // TEMPORARY: solutions saved on the report page, until the backend can store them.
  const [savedSolutions, setSavedSolutions] = useState<Record<number, string>>({})
  const [reportBackTo, setReportBackTo] = useState<'home' | 'reports'>('home')
  const headingRef = useRef<HTMLHeadingElement>(null)
  const hasOpened = useRef(false)
  const toast = useToast()
  // The voice report in progress, so Back keeps what the user already entered.
  const [voiceDraft, setVoiceDraft] = useState<VoiceNoteDraft | null>(null)
  const [savedTranscript, setSavedTranscript] = useState<SavedTranscript | null>(null)

  function startVoiceReport() {
    setVoiceDraft(null)
    setSavedTranscript(null)
    setView('voice')
  }

  function leaveVoiceReport() {
    setVoiceDraft(null)
    setSavedTranscript(null)
    setView('new')
  }

  useEffect(() => {
    let ignore = false

    Promise.all([getDeviations({ reporterId: user.id }), getProjects()])
      .then(([deviations, projects]) => {
        if (ignore) return
        const newestFirst = [...deviations].sort((a, b) =>
          b.created_at.localeCompare(a.created_at),
        )
        setReports({ kind: 'loaded', deviations: newestFirst, projects })
      })
      .catch(() => !ignore && setReports({ kind: 'error' }))

    return () => {
      ignore = true
    }
  }, [user.id])

  // Move focus to the new heading when switching screens, not on first load.
  useEffect(() => {
    if (hasOpened.current) headingRef.current?.focus()
    hasOpened.current = true
  }, [view, page])

  const firstName = user.name.trim().split(/\s+/)[0]
  const initial = user.name.trim().charAt(0).toUpperCase()
  const all = reports.kind === 'loaded' ? reports.deviations : []
  const recent = all.slice(0, recentLimit)
  const pageCount = Math.max(1, Math.ceil(all.length / pageSize))
  const pageReports = all.slice(page * pageSize, (page + 1) * pageSize)

  /** The report with a solution saved in this session, if there is one. */
  function withSavedSolution(report: Deviation): Deviation {
    const solution = savedSolutions[report.id]
    return solution ? { ...report, solution } : report
  }

  const foundReport = all.find((report) => report.id === openReportId)
  const openReport = foundReport ? withSavedSolution(foundReport) : undefined

  function projectName(report: Deviation) {
    return reports.kind === 'loaded'
      ? reports.projects.find((item) => item.id === report.project_id)?.name
      : undefined
  }

  function openAllReports() {
    setPage(0)
    setView('reports')
  }

  function openReportDetail(id: Deviation['id']) {
    setReportBackTo(view === 'reports' ? 'reports' : 'home')
    setOpenReportId(id)
    setView('report')
  }

  /** One clickable report row; used on the home page and in the full list. */
  function renderReportRow(report: Deviation) {
    const project = projectName(report)

    return (
      <li key={report.id}>
        <button
          className="home-report home-report-button"
          type="button"
          onClick={() => openReportDetail(report.id)}
        >
          <span className="home-report-copy">
            <strong>{report.title}</strong>
            <span>
              {project && `${project} · `}
              <time dateTime={report.created_at}>
                {new Date(report.created_at).toLocaleDateString()}
              </time>
            </span>
          </span>
          <span className="solution-status" data-status="sent">
            {withSavedSolution(report).solution ? 'Solution added' : 'Submitted'}
          </span>
        </button>
      </li>
    )
  }

  return (
    <div className="workspace">
      <header className="workspace-header">
        <div className="workspace-header-inner">
          <img className="workspace-logo" src="/turnip-logo.webp" alt="Turnip" />

          <div className="workspace-account">
            <button
              className="home-user"
              type="button"
              aria-current={view === 'profile' ? 'page' : undefined}
              onClick={() => setView('profile')}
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

      {view === 'profile' ? (
        <main className="workspace-main home-main" aria-labelledby="profile-title">
          <button className="text-button login-back" type="button" onClick={() => setView('home')}>
            <span aria-hidden="true">←</span> Back to home
          </button>

          <div className="home-profile-head">
            <span className="profile-avatar profile-avatar-large" aria-hidden="true">
              {initial}
            </span>
            <div>
              <h1 id="profile-title" ref={headingRef} tabIndex={-1}>
                {user.name}
              </h1>
              <p className="home-profile-sub">
                {exampleDiscipline} · {exampleCompany}
              </p>
            </div>
          </div>

          <div className="home-profile-grid">
            <section className="workspace-reports" aria-labelledby="profile-account-title">
              <h2 id="profile-account-title">Account</h2>
              <dl className="profile-info">
                <dt>Work email</dt>
                <dd>{user.email}</dd>
                <dt>Role</dt>
                <dd>{user.role === 'admin' ? 'Admin' : 'Engineer'}</dd>
                <dt>Company</dt>
                <dd>{exampleCompany}</dd>
                <dt>Discipline</dt>
                <dd>{exampleDiscipline}</dd>
              </dl>
              <p className="home-profile-note">
                Company and discipline are example values for now.
              </p>
            </section>

            <section className="workspace-reports" aria-labelledby="profile-activity-title">
              <h2 id="profile-activity-title">Activity</h2>
              {reports.kind === 'loading' && (
                <p className="workspace-report-empty" role="status">
                  Loading…
                </p>
              )}
              {reports.kind === 'error' && (
                <p className="workspace-report-empty" role="alert">
                  Could not load your activity.
                </p>
              )}
              {reports.kind === 'loaded' && (
                <dl className="home-stats">
                  <div>
                    <dt>Submitted reports</dt>
                    <dd>{all.length}</dd>
                  </div>
                  <div>
                    <dt>Last report</dt>
                    <dd>
                      {all.length > 0
                        ? new Date(all[0].created_at).toLocaleDateString()
                        : '—'}
                    </dd>
                  </div>
                </dl>
              )}
            </section>
          </div>

          <button className="profile-logout home-profile-signout" type="button" onClick={onSignOut}>
            Sign out
          </button>
        </main>
      ) : view === 'location' ? (
        <main className="workspace-main home-main" aria-labelledby="location-title">
          <button className="text-button login-back" type="button" onClick={() => setView('home')}>
            <span aria-hidden="true">←</span> Back to home
          </button>
          <h1 id="location-title" ref={headingRef} tabIndex={-1}>
            Where is the deviation?
          </h1>
          <p className="workspace-intro">Add the location of the deviation.</p>
          {/* Placeholder: real GPS comes later */}
          <button className="primary-button" type="button" onClick={() => setView('new')}>
            📍 Use GPS
          </button>
        </main>
      ) : view === 'new' ? (
        <main className="workspace-main home-main" aria-labelledby="new-title">
          <button className="text-button login-back" type="button" onClick={() => setView('location')}>
            <span aria-hidden="true">←</span> Back
          </button>
          <h1 id="new-title" ref={headingRef} tabIndex={-1}>
            New deviation
          </h1>
          <p className="workspace-intro">How do you want to report?</p>
          <div className="workspace-actions">
            <button
              className="workspace-card workspace-card-primary image-card image-card-start"
              type="button"
              onClick={startVoiceReport}
            >
              <span className="workspace-card-copy">
                <strong>Voice note</strong>
                <span>Record what happened, and Turnip writes it down for you.</span>
              </span>
              <span aria-hidden="true">→</span>
            </button>
            <button
              className="workspace-card workspace-card-primary image-card image-card-start"
              type="button"
              onClick={() => setView('image')}
            >
              <span className="workspace-card-copy">
                <strong>Image</strong>
                <span>Start from a photo, screenshot or marked-up drawing.</span>
              </span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </main>
      ) : view === 'voice' ? (
        <VoiceNoteStep
          initialDraft={voiceDraft}
          onBack={leaveVoiceReport}
          onNext={(draft) => {
            setVoiceDraft(draft)
            // A new recording needs a new transcript.
            if (savedTranscript?.recording !== draft.recording) setSavedTranscript(null)
            setView('voice-transcript')
          }}
        />
      ) : view === 'voice-transcript' && voiceDraft ? (
        <VoiceTranscriptStep
          draft={voiceDraft}
          saved={savedTranscript}
          onBack={(current) => {
            setSavedTranscript({ ...current, recording: voiceDraft.recording })
            setView('voice')
          }}
          // Placeholder until saving to the backend is connected.
          onNext={() => toast.show('Transcript saved, details come next', 'success')}
        />
      ) : view === 'image' ? (
        <ImageFlow onExit={() => setView('new')} />
      ) : view === 'reports' ? (
        <main className="workspace-main home-main" aria-labelledby="reports-title">
          <button className="text-button login-back" type="button" onClick={() => setView('home')}>
            <span aria-hidden="true">←</span> Back to home
          </button>
          <h1 id="reports-title" ref={headingRef} tabIndex={-1}>
            My submitted reports
          </h1>
          <p className="workspace-intro">
            {all.length} {all.length === 1 ? 'report' : 'reports'}
          </p>

          <section className="workspace-reports home-reports" aria-label="All reports">
            {pageReports.length > 0 ? (
              <ul className="home-report-list">{pageReports.map(renderReportRow)}</ul>
            ) : (
              <p className="workspace-report-empty" role="status">
                No reports yet.
              </p>
            )}
          </section>

          {pageCount > 1 && (
            <nav className="home-pagination" aria-label="Report pages">
              <button
                className="text-button"
                type="button"
                disabled={page === 0}
                onClick={() => setPage((current) => current - 1)}
              >
                <span aria-hidden="true">←</span> Previous
              </button>
              <span aria-live="polite">
                Page {page + 1} of {pageCount}
              </span>
              <button
                className="text-button"
                type="button"
                disabled={page >= pageCount - 1}
                onClick={() => setPage((current) => current + 1)}
              >
                Next <span aria-hidden="true">→</span>
              </button>
            </nav>
          )}
        </main>
      ) : view === 'report' && openReport ? (
        <ReportDetail
          report={openReport}
          projectName={projectName(openReport)}
          backLabel={reportBackTo === 'reports' ? 'Back to all reports' : 'Back to home'}
          onBack={() => setView(reportBackTo)}
          // TEMPORARY: kept in memory. Replace with an API call (e.g. PATCH /api/deviations/:id)
          // once the backend can store solutions.
          onSaveSolution={(solution) => {
            setSavedSolutions((current) => ({ ...current, [openReport.id]: solution }))
            toast.show('Solution saved', 'success')
          }}
          headingRef={headingRef}
        />
      ) : (
        <main className="workspace-main home-main" aria-labelledby="home-title">
          <h1 id="home-title" ref={headingRef} tabIndex={-1}>
            Hi, {firstName}
          </h1>
          <p className="workspace-intro">Report design deviations and follow them up.</p>

          <div className="home-grid">
            <button
              className="workspace-card workspace-card-primary home-new"
              type="button"
              onClick={() => setView('location')}
            >
              <span className="workspace-document" aria-hidden="true">＋</span>
              <span className="workspace-card-copy">
                <strong>New deviation</strong>
                <span>Add an image or a voice note, and Turnip fills in the details.</span>
              </span>
              <span aria-hidden="true">→</span>
            </button>

            <section className="workspace-reports home-reports" aria-labelledby="home-reports-title">
              <div className="solutions-heading">
                <h2 id="home-reports-title">My submitted reports</h2>
                {all.length > recentLimit && (
                  <button className="text-button" type="button" onClick={openAllReports}>
                    See all ({all.length})
                  </button>
                )}
              </div>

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
              {reports.kind === 'loaded' && all.length === 0 && (
                <p className="workspace-report-empty" role="status">
                  No reports yet. Your first one starts with "New deviation".
                </p>
              )}

              {recent.length > 0 && (
                <ul className="home-report-list">{recent.map(renderReportRow)}</ul>
              )}
            </section>
          </div>

          <p className="home-legacy">
            Looking for our first version?{' '}
            <button className="text-button" type="button" onClick={onOpenLegacy}>
              Open legacy flow
            </button>
          </p>
        </main>
      )}
    </div>
  )
}