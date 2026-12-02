import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError, getMe, login, logout, setUnauthorizedHandler, type User } from './api'
import Workspace from './Workspace'
import './App.css'

const headings = {
  welcome: 'Welcome',
  signin: 'Sign in',
  reset: 'Forgot your password?',
  account: 'Create an account',
}

type View = keyof typeof headings

function App() {
  const [view, setView] = useState<View>('welcome')
  const [status, setStatus] = useState('')
  const [user, setUser] = useState<User | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  // True while we check whether the browser still has a valid session cookie.
  const [isRestoring, setIsRestoring] = useState(true)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const shouldMoveFocus = useRef(false)

  // On page load: ask the API if we're still signed in (cookie from an earlier visit).
  useEffect(() => {
    getMe()
      .then(setUser)
      .catch(() => {}) // 401 = not signed in: show the welcome screen
      .finally(() => setIsRestoring(false))
  }, [])

  // If any request later says the session expired, go back to sign-in.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null)
      shouldMoveFocus.current = true
      setView('signin')
      setStatus('Your session has expired. Please sign in again.')
    })
  }, [])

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

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)

    setIsSubmitting(true)
    setStatus('')
    try {
      setUser(await login(String(fields.get('email')), String(fields.get('password'))))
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

  if (isRestoring) {
    return null // brief: avoids flashing the sign-in screen for signed-in users
  }

  if (user) {
    return (
      <Workspace
        user={user}
        onSignOut={() => {
          logout().catch(() => {}) // cookie expires on its own if this fails
          setUser(null)
          openView('welcome')
        }}
      />
    )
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
              Sign in <span aria-hidden="true">→</span>
            </button>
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
          </>
        )}

        {(view === 'reset' || view === 'account') && (
          <>
            <p className="login-intro">
              {view === 'reset'
                ? 'Password reset is still in preview.'
                : 'Account creation is still in preview.'}
            </p>
            <button
              className="primary-button"
              type="button"
              onClick={() => openView('signin')}
            >
              Back to sign in
            </button>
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
    </main>
  )
}

export default App