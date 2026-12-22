import { useState } from 'react'
import { supabase, MENTOR_DOMAIN, STUDENT_DOMAIN } from './lib/supabase'

const TABS = [
  { id: 'mentor', label: 'Mentor', domain: MENTOR_DOMAIN },
  { id: 'student', label: 'Student', domain: STUDENT_DOMAIN },
]

export default function AuthScreen() {
  const [mode, setMode] = useState('signin')
  const [role, setRole] = useState('mentor')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [campus, setCampus] = useState('')
  const [mentorRole, setMentorRole] = useState('')
  const [squadName, setSquadName] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const activeDomain = role === 'mentor' ? MENTOR_DOMAIN : STUDENT_DOMAIN

  function reset() {
    setError('')
    setNotice('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    reset()
    setBusy(true)

    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        return
      }

      // Sign up: pass requested_role through user metadata so the server-side
      // trigger can verify the email domain matches the role.
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName, requested_role: role },
        },
      })
      if (error) throw error

      const userId = data?.user?.id
      if (userId) {
        if (role === 'mentor') {
          await supabase
            .from('profiles')
            .update({ campus, mentor_role: mentorRole })
            .eq('id', userId)
        } else {
          await supabase
            .from('profiles')
            .update({ squad_name: squadName })
            .eq('id', userId)
        }
      }

      setNotice('Account created. You can now sign in.')
      setMode('signin')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-head">
          <div className="logo">
            <span className="logo-mark">L</span>
            <span className="logo-text">
              LeetCode<span className="logo-accent">Tracker</span>
            </span>
          </div>
          <p className="auth-sub">
            LeetCode streak &amp; rank tracking for Kalvium squads
          </p>
        </div>

        <div className="tab-row">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab ${role === t.id ? 'tab-active' : ''}`}
              onClick={() => {
                setRole(t.id)
                reset()
              }}
            >
              {t.label}
              <span className="tab-domain">@{t.domain}</span>
            </button>
          ))}
        </div>

        <div className="auth-toggle">
          <button
            type="button"
            className={mode === 'signin' ? 'active' : ''}
            onClick={() => {
              setMode('signin')
              reset()
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            className={mode === 'signup' ? 'active' : ''}
            onClick={() => {
              setMode('signup')
              reset()
            }}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {mode === 'signup' && (
            <label>
              Full name
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your name"
                required
              />
            </label>
          )}

          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={`you@${activeDomain}`}
              required
            />
          </label>
          <p className="field-hint">
            {role === 'mentor'
              ? `Mentors must register with an @${MENTOR_DOMAIN} email.`
              : `Students must register with an @${STUDENT_DOMAIN} email.`}
          </p>

          {mode === 'signup' && role === 'mentor' && (
            <>
              <label>
                Campus
                <input
                  type="text"
                  value={campus}
                  onChange={(e) => setCampus(e.target.value)}
                  placeholder="e.g. Kalvium Bengaluru"
                  required
                />
              </label>
              <label>
                Your role
                <input
                  type="text"
                  value={mentorRole}
                  onChange={(e) => setMentorRole(e.target.value)}
                  placeholder="e.g. Academic Mentor, Placement Coordinator"
                  required
                />
              </label>
            </>
          )}

          {mode === 'signup' && role === 'student' && (
            <label>
              Squad name
              <input
                type="text"
                value={squadName}
                onChange={(e) => setSquadName(e.target.value)}
                placeholder="Your squad, e.g. Squad Nova"
                required
              />
            </label>
          )}

          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'}
              required
              minLength={6}
            />
          </label>

          {error && <div className="form-error">{error}</div>}
          {notice && <div className="form-notice">{notice}</div>}

          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        </form>
      </div>
      <p className="auth-footnote">
        Mentors manage squads and student sheets. Students can only view their own ranking.
      </p>
    </div>
  )
}
