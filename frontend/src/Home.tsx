import { useEffect, useRef, useState } from 'react'
import {
  getDeviations,
  getProjects,
  type CaseStatus,
  type Deviation,
  type Project,
  type User,
} from './api'
import ImageFlow from './ImageFlow'
import VoiceFlow from './report/VoiceFlow'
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

type View = 'home' | 'location' | 'new' | 'image' | 'voice' | 'profile'

const recentLimit = 5

// Status chip text, and which colour of the existing chips it uses.
const statusChips: Record<CaseStatus, { label: string; tone: string }> = {
  unresolved: { label: 'Unresolved', tone: 'sent' },
  assigned: { label: 'Assigned', tone: 'seen' },
  fixed: { label: 'Fixed', tone: 'handled' },
  closed: { label: 'Closed', tone: 'handled' },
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
  const [showAll, setShowAll] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const hasOpened = useRef(false)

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

  // Move focus to the new heading when switching screens, not on first load.
  useEffect(() => {
    if (hasOpened.current) headingRef.current?.focus()
    hasOpened.current = true
  }, [view])

  const firstName = user.name.trim().split(/\s+/)[0]
  const initial = user.name.trim().charAt(0).toUpperCase()
  const all = reports.kind === 'loaded' ? reports.deviations : []
  const visible = showAll ? all : all.slice(0, recentLimit)
  const assigned = reports.kind === 'loaded' ? reports.assigned : []
  const projects = reports.kind === 'loaded' ? reports.projects : []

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
              onClick={() => setView('voice')}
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
        <VoiceFlow onExit={() => setView('new')} onFinish={() => setView('home')} />
      ) : view === 'image' ? (
        <ImageFlow onExit={() => setView('new')} onFinish={() => setView('home')} />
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

            <div className="home-lists">
              <section className="workspace-reports home-reports" aria-labelledby="home-reports-title">
                <div className="solutions-heading">
                  <h2 id="home-reports-title">My submitted reports</h2>
                  {all.length > recentLimit && (
                    <button
                      className="text-button"
                      type="button"
                      aria-expanded={showAll}
                      aria-controls="home-reports-list"
                      onClick={() => setShowAll((open) => !open)}
                    >
                      {showAll ? 'Show less' : `See all (${all.length})`}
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
                <ReportList id="home-reports-list" reports={visible} projects={projects} />
              </section>

              {/* Cases a colleague (or you) made you case officer for: you follow them up. */}
              {assigned.length > 0 && (
                <section
                  className="workspace-reports home-reports"
                  aria-labelledby="home-assigned-title"
                >
                  <div className="solutions-heading">
                    <h2 id="home-assigned-title">Assigned to me</h2>
                  </div>
                  <ReportList id="home-assigned-list" reports={assigned} projects={projects} />
                </section>
              )}
            </div>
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
}

/** Cases with case number, project, date and status. Legacy reports have no case number. */
function ReportList({ id, reports, projects }: ReportListProps) {
  if (reports.length === 0) return null

  return (
    <ul id={id} className="home-report-list">
      {reports.map((report) => {
        const project = projects.find((item) => item.id === report.project_id)
        const chip = statusChips[report.status]

        return (
          <li key={report.id} className="home-report">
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
            <span className="solution-status" data-status={chip.tone}>
              {chip.label}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
