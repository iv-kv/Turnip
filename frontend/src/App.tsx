import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError, getMe, login, logout, setUnauthorizedHandler, type User } from './api'
import { useToast } from './toast/toastContext'
import { spotCodeFromPath } from './scanLink'
import Home from './Home'
import Workspace from './Workspace'
import DataNotice, { hasReadDataNotice } from './DataNotice'
import './App.css'

const headings = {
  welcome: 'Welcome',
  signin: 'Sign in',
  reset: 'Forgot your password?',
  account: 'Create an account',
  about: 'About Turnip',
}

type View = keyof typeof headings
type AboutReturnView = 'welcome' | 'signin' | 'account'

const aboutBackLabels: Record<AboutReturnView, string> = {
  welcome: 'Back to welcome',
  signin: 'Back to sign in',
  account: 'Back to sign up',
}

function App() {
  // Opened from a QR code with the phone's camera app: /scan/<code>.
  // Kept until Workspace has looked it up, also across signing in.
  const [scanCode, setScanCode] = useState(() => spotCodeFromPath(window.location.pathname))
  const [view, setView] = useState<View>(() => (scanCode ? 'signin' : 'welcome'))
  const [aboutReturnView, setAboutReturnView] = useState<AboutReturnView>('signin')
  const [status, setStatus] = useState(() =>
    scanCode ? 'Sign in to report a deviation from this QR code.' : '',
  )
  const [user, setUser] = useState<User | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isRestoring, setIsRestoring] = useState(true)
  const [showLegacy, setShowLegacy] = useState(false)
  const [dataNoticeEmail, setDataNoticeEmail] = useState<string | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const shouldMoveFocus = useRef(false)
  const toast = useToast()

  // Restore an existing session using the backend cookie.
  useEffect(() => {
    getMe()
      .then(setUser)
      .catch(() => { }) // 401 = not signed in: show the welcome screen
      .finally(() => setIsRestoring(false))
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null)
      shouldMoveFocus.current = true
      setView('signin')
      setStatus('')
      toast.show('Your session expired. Please sign in again.', 'info')
    })
  }, [toast])

  useEffect(() => {
    if (shouldMoveFocus.current) {
      headingRef.current?.focus()
      shouldMoveFocus.current = false
    }
  }, [view])

  function openView(nextView: View) {
    shouldMoveFocus.current = true
    setStatus('')
    setView(nextView)
  }

  function readMoreLink(from: AboutReturnView) {
    return (
      <p className="login-account">
        <button
          className="text-button"
          type="button"
          onClick={() => {
            setAboutReturnView(from)
            openView('about')
          }}
        >
          Read more
        </button>
      </p>
    )
  }

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)

    setIsSubmitting(true)
    setStatus('')
    try {
      const signedIn = await login(String(fields.get('email')), String(fields.get('password')))
      setUser(signedIn)
      toast.show(`Welcome, ${signedIn.name}!`)
    } catch (error) {
      setStatus(
        error instanceof ApiError && error.status === 401
          ? 'Incorrect email or password.'
          : 'Could not reach the server. Please try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  function handleCreateAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const name = String(fields.get('name') ?? '').trim()

    if (!name) {
      setStatus('Enter your name.')
      return
    }

    if (fields.get('password') !== fields.get('confirmPassword')) {
      setStatus('Passwords do not match. Please try again.')
      return
    }

    form.reset()
    setStatus('Account creation is in preview. No account was created.')

    // First sign-up with this email: explain how Turnip uses their data.
    const email = String(fields.get('email') ?? '')
    if (!hasReadDataNotice(email)) setDataNoticeEmail(email)
  }

  if (isRestoring) {
    return null
  }

  if (user) {
    const signOut = () => {
      logout().catch(() => { }) // cookie expires on its own if this fails
      setUser(null)
      setShowLegacy(false)
      toast.show("You're logged out", 'info')
      openView('welcome')
    }

    // The first version (phone reports on site) is kept behind "Legacy flow".
    // QR links (/scan/<code>) belong to it, so they open it directly.
    if (showLegacy || scanCode) {
      return (
        <Workspace
          user={user}
          scanCode={scanCode}
          onScanCodeUsed={() => {
            setScanCode(null)
            setShowLegacy(true)
            // Back to "/", so a reload doesn't open the same QR code again.
            window.history.replaceState(null, '', '/')
          }}
          onExitLegacy={() => setShowLegacy(false)}
          onSignOut={signOut}
        />
      )
    }

    return <Home user={user} onSignOut={signOut} onOpenLegacy={() => setShowLegacy(true)} />
  }

  return (
    <main className="login-layout" data-view={view}>
      <section className="login-panel" aria-labelledby="login-heading">
        <img className="login-logo" src="/turnip-logo.webp" alt="Turnip" />

        {view === 'signin' && (
          <button
            className="text-button login-back"
            type="button"
            onClick={() => openView('welcome')}
          >
            <span aria-hidden="true">←</span> Back to welcome
          </button>
        )}

        {view === 'account' && (
          <button
            className="text-button login-back"
            type="button"
            onClick={() => openView('signin')}
          >
            <span aria-hidden="true">←</span> Back to sign in
          </button>
        )}

        {view === 'about' && (
          <button
            className="text-button login-back"
            type="button"
            onClick={() => openView(aboutReturnView)}
          >
            <span aria-hidden="true">←</span>{' '}
            {aboutBackLabels[aboutReturnView]}
          </button>
        )}

        <h1 id="login-heading" ref={headingRef} tabIndex={-1}>
          {headings[view]}
        </h1>

        {view === 'welcome' && (
          <>
            <p className="login-intro">Sign in to get started.</p>

            <button
              className="primary-button welcome-enter"
              type="button"
              onClick={() => openView('signin')}
            >
              Sign in
            </button>

            <div className="welcome-read-more">
              <p className="welcome-mantra">
                Learn from the past. Build for the future.
              </p>
              {readMoreLink('welcome')}
            </div>
          </>
        )}

        {view === 'signin' && (
          <>
            <p className="login-intro">Use your email address to continue.</p>

            <form
              className="login-form"
              onChange={() => setStatus('')}
              onSubmit={handleSignIn}
            >
              <div className="login-field">
                <label htmlFor="email">Email</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="name@example.com"
                  required
                />
              </div>

              <div className="login-field">
                <label htmlFor="password">Password</label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
                <button
                  className="text-button login-forgot"
                  type="button"
                  onClick={() => openView('reset')}
                >
                  Forgot password?
                </button>
              </div>

              <button className="primary-button" type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Signing in…' : 'Sign in'}
              </button>
              <p className="login-status" role="status">
                {status}
              </p>
            </form>

            <p className="login-account">
              No account?{' '}
              <button
                className="text-button"
                type="button"
                onClick={() => openView('account')}
              >
                Create one
              </button>
            </p>

            {readMoreLink('signin')}
          </>
        )}

        {view === 'account' && (
          <>
            <p className="login-intro">
              Try the sign-up form with example details.
            </p>

            <form
              className="login-form"
              onChange={() => setStatus('')}
              onSubmit={handleCreateAccount}
            >
              <div className="login-field">
                <label htmlFor="signup-name">Name</label>
                <input
                  id="signup-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Full name"
                  required
                />
              </div>

              <div className="login-field">
                <label htmlFor="signup-email">Work email</label>
                <input
                  id="signup-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@company.com"
                  required
                />
              </div>

              <div className="login-field">
                <label htmlFor="signup-password">Password</label>
                <input
                  id="signup-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                />
              </div>

              <div className="login-field">
                <label htmlFor="signup-confirm-password">Confirm password</label>
                <input
                  id="signup-confirm-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                />
              </div>

              <button className="primary-button" type="submit">
                Sign up
              </button>
              <p className="login-status" role="status">
                {status}
              </p>
            </form>

            {readMoreLink('account')}
          </>
        )}

        {view === 'about' && (
          <p className="login-intro">
            Turnip helps construction teams report deviations on site and follow up on
            what was reported. By sharing what they learn, teams can prevent similar
            problems on future projects.
          </p>
        )}

        {view === 'reset' && (
          <>
            <p className="login-intro">
              Enter the work email you use to sign in.
            </p>

            <form
              className="login-form"
              onChange={() => setStatus('')}
              onSubmit={(event) => {
                event.preventDefault()
                setStatus('Password reset is in preview. No email was sent.')
              }}
            >
              <div className="login-field">
                <label htmlFor="reset-email">Work email</label>
                <input
                  id="reset-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@company.com"
                  required
                />
              </div>

              <button className="primary-button" type="submit">
                Request password reset
              </button>

              <p className="login-status" role="status">
                {status}
              </p>

              <button
                className="text-button"
                type="button"
                onClick={() => openView('signin')}
              >
                Back to sign in
              </button>
            </form>
          </>
        )}
      </section>

      <aside className="login-visual" aria-label="About Turnip">
        <video autoPlay loop muted playsInline aria-hidden="true">
          <source src="/turnip-building.mp4" type="video/mp4" />
        </video>

        <p className="login-mantra">
          <span>Learn from the past.</span>
          <span>Build for the future.</span>
        </p>
      </aside>

      {dataNoticeEmail !== null && (
        <DataNotice email={dataNoticeEmail} onClose={() => setDataNoticeEmail(null)} />
      )}
    </main>
  )
}

export default App