import { useEffect, useRef, useState } from 'react'
import {
  getDeviations,
  getProjects,
  updateDeviation,
  type CaseStatus,
  type Deviation,
  type Project,
  type UpdateDeviationInput,
  type User,
} from './api'
import ConnectedSystems from './ConnectedSystems'
import NewReport from './report/NewReport'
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
  | { kind: 'loaded'; deviations: Deviation[]; assigned: Deviation[]; projects: Project[] }

type View =
  | 'home'
  | 'new' // a new report: "New case", details, review and send
  | 'profile'
  | 'reports'
  | 'report'

// The home page shows the newest reports; "See all" opens the full list, page by page.
const recentLimit = 8
const pageSize = 10

// Status chip text, and which colour of the existing chips it uses.
const statusChips: Record<CaseStatus, { label: string; tone: string }> = {
  unresolved: { label: 'Unresolved', tone: 'sent' },
  assigned: { label: 'In progress', tone: 'seen' },
  fixed: { label: 'Solved', tone: 'handled' },
  closed: { label: 'Closed', tone: 'handled' },
}

/** Which of my submitted reports the full list shows. The profile summary links to each. */
type ReportFilter = 'all' | 'open' | 'verify' | 'closed'

const reportFilters: Record<ReportFilter, { title: string; statuses: CaseStatus[] | null }> = {
  all: { title: 'My submitted reports', statuses: null },
  open: { title: 'Open reports', statuses: ['unresolved', 'assigned'] },
  // Someone marked it solved: the reporter checks the solution and closes it.
  verify: { title: 'Waiting for your verification', statuses: ['fixed'] },
  closed: { title: 'Closed reports', statuses: ['closed'] },
}

/** Pill text for each status filter on the full list. */
const filterLabels: Record<ReportFilter, string> = {
  all: 'All',
  open: 'Open',
  verify: 'Waiting for verification',
  closed: 'Closed',
}

function newestFirst(deviations: Deviation[]) {
  return [...deviations].sort((a, b) => b.created_at.localeCompare(a.created_at))
}

// Shown on the profile until users get real company and discipline fields.
const exampleCompany = 'Turnip Demo AS'
const exampleDiscipline = 'RIB · Structural engineering'

/** Desktop start page for design engineers. */
export default function Home({ user, onSignOut, onOpenLegacy }: HomeProps) {
  const [view, setView] = useState<View>('home')
  const [reports, setReports] = useState<ReportsState>({ kind: 'loading' })
  // Full list of reports: which page is shown (0 = first).
  const [page, setPage] = useState(0)
  // Full list: which reports it shows, and where its Back button returns to.
  const [reportFilter, setReportFilter] = useState<ReportFilter>('all')
  const [reportsBackTo, setReportsBackTo] = useState<'home' | 'profile'>('home')
  // Full list: search by title, text, case number, project or place.
  const [reportSearch, setReportSearch] = useState('')
  // The report opened from a list, and where its Back button returns to.
  const [openReportId, setOpenReportId] = useState<Deviation['id'] | null>(null)
  const [reportBackTo, setReportBackTo] = useState<'home' | 'reports'>('home')
  // A new key for each new report, so it starts empty.
  const [newReportKey, setNewReportKey] = useState(0)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const hasOpened = useRef(false)
  const toast = useToast()

  const isHome = view === 'home'

  // Load the lists on the home screen, and again when coming back to it (e.g. after
  // a new report). The old lists stay visible while the new ones load.
  useEffect(() => {
    if (!isHome) return
    let ignore = false

    Promise.all([
      getDeviations({ reporterId: user.id }),
      getDeviations({ caseOfficerId: user.id }),
      getProjects(),
    ])
      .then(([deviations, assigned, projects]) => {
        if (ignore) return
        setReports({
          kind: 'loaded',
          deviations: newestFirst(deviations),
          assigned: newestFirst(assigned),
          projects,
        })
      })
      .catch(() => !ignore && setReports({ kind: 'error' }))

    return () => {
      ignore = true
    }
  }, [user.id, isHome])

  // Move focus to the new heading when switching screens, not on first load, and not
  // while the user is typing in the search or picking a filter.
  useEffect(() => {
    const isTyping = document.activeElement instanceof HTMLInputElement
    if (hasOpened.current && !isTyping) headingRef.current?.focus()
    hasOpened.current = true
  }, [view, page])

  const firstName = user.name.trim().split(/\s+/)[0]
  const initial = user.name.trim().charAt(0).toUpperCase()
  const all = reports.kind === 'loaded' ? reports.deviations : []
  const assigned = reports.kind === 'loaded' ? reports.assigned : []
  const projects = reports.kind === 'loaded' ? reports.projects : []
  const recent = all.slice(0, recentLimit)
  const withStatus = (statuses: CaseStatus[] | null) =>
    statuses ? all.filter((report) => statuses.includes(report.status)) : all
  const searchQuery = reportSearch.trim().toLowerCase()
  const listed = withStatus(reportFilters[reportFilter].statuses).filter(
    (report) =>
      !searchQuery ||
      [
        report.title,
        report.description ?? '',
        report.case_number ?? '',
        report.location ?? '',
        projectName(report) ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(searchQuery),
  )
  const pageCount = Math.max(1, Math.ceil(listed.length / pageSize))
  const pageReports = listed.slice(page * pageSize, (page + 1) * pageSize)

  // Profile summary: my submitted reports by where they are in the lifecycle.
  const openCount = withStatus(reportFilters.open.statuses).length
  const verifyCount = withStatus(reportFilters.verify.statuses).length
  const closedCount = withStatus(reportFilters.closed.statuses).length

  // A report can be opened from "My submitted reports" or from "Assigned to me".
  const openReport = [...all, ...assigned].find((report) => report.id === openReportId)

  /** Saves the change, then shows the case as the server sent it back, in both lists. */
  async function saveCase(id: Deviation['id'], input: UpdateDeviationInput, message: string) {
    const updated = await updateDeviation(id, input)
    const replace = (list: Deviation[]) =>
      list.map((report) => (report.id === updated.id ? updated : report))
    setReports((current) =>
      current.kind === 'loaded'
        ? { ...current, deviations: replace(current.deviations), assigned: replace(current.assigned) }
        : current,
    )
    toast.show(message, 'success')
  }

  function projectName(report: Deviation) {
    return projects.find((item) => item.id === report.project_id)?.name
  }

  function openAllReports() {
    openReportList('all', 'home')
  }

  /** Opens the full list with only the reports behind one number (or all of them). */
  function openReportList(filter: ReportFilter, backTo: 'home' | 'profile') {
    setReportFilter(filter)
    setReportsBackTo(backTo)
    setReportSearch('')
    setPage(0)
    setView('reports')
  }

  function startNewReport() {
    setNewReportKey((key) => key + 1)
    setView('new')
  }

  function openReportDetail(id: Deviation['id']) {
    setReportBackTo(view === 'reports' ? 'reports' : 'home')
    setOpenReportId(id)
    setView('report')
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
                <>
                  <dl className="home-stats home-stats-three">
                    <StatLink
                      label="Open"
                      count={openCount}
                      onOpen={() => openReportList('open', 'profile')}
                    />
                    <StatLink
                      label="Waiting for your verification"
                      count={verifyCount}
                      onOpen={() => openReportList('verify', 'profile')}
                    />
                    <StatLink
                      label="Closed"
                      count={closedCount}
                      onOpen={() => openReportList('closed', 'profile')}
                    />
                  </dl>
                  <p className="home-profile-note">
                    {all.length} {all.length === 1 ? 'report' : 'reports'} in total
                    {all.length > 0 &&
                      ` · last one ${new Date(all[0].created_at).toLocaleDateString()}`}
                  </p>
                </>
              )}
            </section>

            <ConnectedSystems />
          </div>

          <button className="profile-logout home-profile-signout" type="button" onClick={onSignOut}>
            Sign out
          </button>
        </main>
      ) : view === 'new' ? (
        <NewReport
          key={newReportKey}
          earlierReports={newestFirst([...all, ...assigned])}
          onExit={() => setView('home')}
          onFinish={() => setView('home')}
        />
      ) : view === 'reports' ? (
        <main className="workspace-main home-main" aria-labelledby="reports-title">
          <button
            className="text-button login-back"
            type="button"
            onClick={() => setView(reportsBackTo)}
          >
            <span aria-hidden="true">←</span>{' '}
            {reportsBackTo === 'profile' ? 'Back to profile' : 'Back to home'}
          </button>
          <h1 id="reports-title" ref={headingRef} tabIndex={-1}>
            My submitted reports
          </h1>
          <p className="workspace-intro">
            {listed.length} {listed.length === 1 ? 'report' : 'reports'}
          </p>

          <div className="reports-toolbar">
            <div className="login-field">
              <label htmlFor="reports-search">Search your reports</label>
              <input
                id="reports-search"
                type="search"
                placeholder="Title, case number, project or text"
                value={reportSearch}
                onChange={(event) => {
                  setReportSearch(event.target.value)
                  setPage(0)
                }}
              />
            </div>

            <fieldset className="image-flow-category">
              <legend>Status</legend>
              <div className="image-flow-pills">
                {(Object.keys(reportFilters) as ReportFilter[]).map((filter) => (
                  <label className="image-flow-pill" key={filter}>
                    <input
                      type="radio"
                      name="report-filter"
                      value={filter}
                      checked={reportFilter === filter}
                      onChange={() => {
                        setReportFilter(filter)
                        setPage(0)
                      }}
                    />
                    <span>
                      {filterLabels[filter]} ({withStatus(reportFilters[filter].statuses).length})
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <section
            className="workspace-reports home-reports"
            aria-label={reportFilters[reportFilter].title}
          >
            {pageReports.length > 0 ? (
              <ReportList
                id="all-reports-list"
                reports={pageReports}
                projects={projects}
                onOpen={openReportDetail}
              />
            ) : (
              <p className="workspace-report-empty" role="status">
                {searchQuery
                  ? 'No reports match your search.'
                  : reportFilter === 'all'
                    ? 'No reports yet.'
                    : 'No reports here right now.'}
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
          statusChip={statusChips[openReport.status]}
          backLabel={reportBackTo === 'reports' ? 'Back to all reports' : 'Back to home'}
          onBack={() => setView(reportBackTo)}
          onSaveSolution={(solution) => saveCase(openReport.id, { solution }, 'Solution saved')}
          onChangeStatus={(status, solution) =>
            saveCase(
              openReport.id,
              // Only send a solution when there is text: an empty one removes it.
              solution ? { status, solution } : { status },
              'Status updated',
            )
          }
          headingRef={headingRef}
        />
      ) : (
        <main className="workspace-main home-main" aria-labelledby="home-title">
          <h1 id="home-title" ref={headingRef} tabIndex={-1}>
            Hi, {firstName}
          </h1>
          <p className="workspace-intro">Report design deviations and follow them up.</p>

          <div className="home-columns">
            <button
              className="workspace-card workspace-card-primary home-new home-action"
              type="button"
              onClick={startNewReport}
            >
              <span className="workspace-document" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor"
                  strokeWidth="2" strokeLinecap="round">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </span>
              <span className="workspace-card-copy">
                <strong>New deviation</strong>
                <span>
                  Add an image, a voice note or a description, and Turnip fills in the details.
                </span>
              </span>
              <span aria-hidden="true">→</span>
            </button>

            {/* Placeholder: the knowledge bank (how others solved similar problems) comes later. */}
            <button
              className="workspace-card home-explore home-action"
              type="button"
              aria-disabled="true"
              aria-describedby="home-explore-soon"
            >
              <span className="workspace-document" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor"
                  strokeWidth="2" strokeLinecap="round">
                  <circle cx="11" cy="11" r="6.5" />
                  <path d="M16 16l4.5 4.5" />
                </svg>
              </span>
              <span className="workspace-card-copy">
                <strong>
                  Explore solutions
                  <span id="home-explore-soon" className="image-flow-suggested">
                    Coming soon
                  </span>
                </strong>
                <span>Search how others solved similar problems.</span>
              </span>
              <span aria-hidden="true">→</span>
            </button>

            {/* Cases a colleague (or you) made you case officer for: you follow them up. */}
            <section
              className="workspace-reports home-reports"
              aria-labelledby="home-assigned-title"
            >
              <div className="solutions-heading">
                <h2 id="home-assigned-title">Assigned to me</h2>
              </div>
              {reports.kind === 'loaded' && assigned.length === 0 && (
                <p className="workspace-report-empty" role="status">
                  Nothing is assigned to you right now.
                </p>
              )}
              <ReportList
                id="home-assigned-list"
                reports={assigned}
                projects={projects}
                onOpen={openReportDetail}
              />
            </section>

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
              <ReportList
                id="home-reports-list"
                reports={recent}
                projects={projects}
                onOpen={openReportDetail}
              />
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

type ReportListProps = {
  id: string
  reports: Deviation[]
  projects: Project[]
  /** Opens one report's detail page. */
  onOpen: (id: Deviation['id']) => void
}

/**
 * Clickable cases with case number, project, date and status.
 * Legacy reports have no case number.
 */
function ReportList({ id, reports, projects, onOpen }: ReportListProps) {
  if (reports.length === 0) return null

  return (
    <ul id={id} className="home-report-list">
      {reports.map((report) => {
        const project = projects.find((item) => item.id === report.project_id)
        const chip = statusChips[report.status]

        return (
          <li key={report.id}>
            <button
              className="home-report home-report-button"
              type="button"
              onClick={() => onOpen(report.id)}
            >
              <span className="home-report-copy">
                <strong>{report.title}</strong>
                <span>
                  {report.case_number && `${report.case_number} · `}
                  {project && `${project.name} · `}
                  <time dateTime={report.created_at}>
                    {new Date(report.created_at).toLocaleDateString()}
                  </time>
                </span>
              </span>
              {chip && (
                <span className="solution-status" data-status={chip.tone}>
                  {chip.label}
                </span>
              )}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
type StatLinkProps = {
  label: string
  count: number
  /** Opens the list of the reports behind this number. */
  onOpen: () => void
}

/** One number in the profile summary. The whole tile is clickable. */
function StatLink({ label, count, onOpen }: StatLinkProps) {
  return (
    <div className="home-stat-link-tile">
      <dt>{label}</dt>
      <dd>
        <button
          className="home-stat-link"
          type="button"
          aria-label={`${label}: ${count} ${count === 1 ? 'report' : 'reports'}. Show the list`}
          onClick={onOpen}
        >
          {count}
        </button>
      </dd>
    </div>
  )
}