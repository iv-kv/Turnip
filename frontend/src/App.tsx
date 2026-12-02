import { useEffect, useRef, useState } from 'react'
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
  const [isSignedIn, setIsSignedIn] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const shouldMoveFocus = useRef(false)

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

  if (isSignedIn) {
    return (
      <Workspace
        onSignOut={() => {
          setIsSignedIn(false)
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
              onSubmit={(event) => {
                event.preventDefault()
                const fields = new FormData(event.currentTarget)

                if (
                  fields.get('email') === 'elise@example.com' &&
                  fields.get('password') === 'demo123'
                ) {
                  setIsSignedIn(true)
                  return
                }

                setStatus('Incorrect email or password.')
              }}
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

              <button className="primary-button" type="submit">
                Sign in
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