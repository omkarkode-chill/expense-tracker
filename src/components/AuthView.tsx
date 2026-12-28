import { Cloud, Lock, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import type { SupabaseConfig } from '../types'

interface AuthViewProps {
  config: SupabaseConfig | null
  onSignIn: (email: string, password: string) => Promise<void>
  onSignUp: (email: string, password: string) => Promise<{ needsConfirmation: boolean }>
  onSaveConfig: (url: string, anonKey: string) => void
  onEnterLocalMode: () => void
}

export function AuthView({ config, onSignIn, onSignUp, onSaveConfig, onEnterLocalMode }: AuthViewProps) {
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [showConfig, setShowConfig] = useState(!config)
  const [supaUrl, setSupaUrl] = useState(config?.url ?? '')
  const [supaKey, setSupaKey] = useState(config?.anonKey ?? '')

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setSubmitting(true)
    try {
      if (authTab === 'signin') {
        await onSignIn(email, password)
      } else {
        const res = await onSignUp(email, password)
        if (res.needsConfirmation) {
          setNotice('Account created. Check your email to confirm, then sign in.')
          setAuthTab('signin')
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.')
    } finally {
      setSubmitting(false)
    }
  }

  function handleConfigSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    try {
      onSaveConfig(supaUrl, supaKey)
      setShowConfig(false)
      setNotice('Supabase connected. Sign in below to sync your expenses.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid Supabase settings.')
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 64 64"
            fill="none"
            className="brand-mark"
            style={{ width: 42, height: 42, borderRadius: 12 }}
            aria-hidden="true"
          >
            <rect width="64" height="64" rx="16" fill="#0F5C4D" />
            <rect x="14" y="18" width="36" height="28" rx="6" fill="#F5F4F0" />
            <path d="M14 27H50" stroke="#0F5C4D" strokeWidth="2.5" />
            <rect x="20" y="34" width="12" height="4" rx="2" fill="#0F5C4D" />
            <circle cx="42" cy="36" r="3" fill="#D97736" />
            <path d="M24 18C24 14.6863 26.6863 12 30 12H34C37.3137 12 40 14.6863 40 18" stroke="#A7D7C5" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <div>
            <h1 className="auth-title">Spendlog</h1>
            <p className="auth-desc">
              {config
                ? 'Sign in to access your private, cloud-synced expenses.'
                : 'Connect your free Supabase project for private phone and laptop sync.'}
            </p>
          </div>
        </div>

        {error && <p className="form-error">{error}</p>}
        {notice && <p className="form-success">{notice}</p>}

        {config && !showConfig ? (
          <>
            <div className="auth-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'signin'}
                className={authTab === 'signin' ? 'active' : ''}
                onClick={() => {
                  setAuthTab('signin')
                  setError(null)
                }}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'signup'}
                className={authTab === 'signup' ? 'active' : ''}
                onClick={() => {
                  setAuthTab('signup')
                  setError(null)
                }}
              >
                Create account
              </button>
            </div>

            <form onSubmit={handleAuthSubmit}>
              <div className="form-field">
                <label htmlFor="auth-email" className="form-label">
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  className="input"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="form-field">
                <label htmlFor="auth-password" className="form-label">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  className="input"
                  autoComplete={authTab === 'signin' ? 'current-password' : 'new-password'}
                  minLength={6}
                  placeholder="At least 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <button type="submit" id="auth-submit-btn" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
                <Lock size={16} />
                {submitting ? 'Please wait…' : authTab === 'signin' ? 'Sign in' : 'Create account'}
              </button>
            </form>

            {config.source === 'manual' && (
              <div style={{ marginTop: 12, textAlign: 'center' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowConfig(true)}
                >
                  Change Supabase project
                </button>
              </div>
            )}
          </>
        ) : (
          <form onSubmit={handleConfigSubmit}>
            <ol className="auth-steps">
              <li>Create a free project on Supabase.</li>
              <li>Run <code>supabase/schema.sql</code> in its SQL Editor.</li>
              <li>Paste your Project URL and Publishable / Anon key below.</li>
            </ol>
            <div className="form-field">
              <label htmlFor="supa-url" className="form-label">
                Supabase Project URL
              </label>
              <input
                id="supa-url"
                type="url"
                className="input"
                placeholder="https://xyzcompany.supabase.co"
                value={supaUrl}
                onChange={(e) => setSupaUrl(e.target.value)}
                required
              />
            </div>
            <div className="form-field">
              <label htmlFor="supa-key" className="form-label">
                Publishable / Anon Key
              </label>
              <input
                id="supa-key"
                type="text"
                className="input"
                placeholder="sb_publishable_... or eyJ..."
                value={supaKey}
                onChange={(e) => setSupaKey(e.target.value)}
                required
              />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {config && (
                <button type="button" className="btn btn-secondary" onClick={() => setShowConfig(false)}>
                  Back
                </button>
              )}
              <button type="submit" id="save-supa-config-btn" className="btn btn-primary" style={{ flex: 1 }}>
                <Cloud size={16} />
                Connect cloud sync
              </button>
            </div>
          </form>
        )}

        <div className="auth-divider">or</div>

        <button
          type="button"
          id="try-local-btn"
          className="btn btn-secondary"
          style={{ width: '100%' }}
          onClick={onEnterLocalMode}
        >
          Try locally in this browser
        </button>

        <div className="auth-privacy">
          <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 2, color: 'var(--accent)' }} />
          <span>
            No expense data is ever stored in GitHub. With Supabase Row Level Security enabled, only your signed-in account can read or edit your records.
          </span>
        </div>
      </div>
    </main>
  )
}
