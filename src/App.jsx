import { useState } from 'react'
import { AuthProvider, useAuth } from './lib/AuthContext'
import AuthScreen from './AuthScreen'
import MentorDashboard from './pages/MentorDashboard'
import StudentDashboard from './pages/StudentDashboard'
import { Logo, Spinner } from './components/ui'

function Shell() {
  const { session, profile, loading, signOut } = useAuth()
  const [profileOverride, setProfileOverride] = useState(null)

  if (loading) {
    return (
      <div className="page-center">
        <Spinner />
      </div>
    )
  }

  if (!session || !profile) return <AuthScreen />

  const activeProfile = profileOverride || profile

  return (
    <div className="app">
      <header className="topbar">
        <Logo />
        <div className="topbar-user">
          <span className="topbar-name">{activeProfile.full_name || activeProfile.email}</span>
          <button type="button" className="btn btn-ghost" onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>

      <main className="main">
        {activeProfile.role === 'mentor' ? (
          <MentorDashboard
            profile={activeProfile}
            onProfileUpdate={(p) => setProfileOverride(p)}
          />
        ) : (
          <StudentDashboard
            profile={activeProfile}
            onProfileUpdate={(p) => setProfileOverride(p)}
          />
        )}
      </main>

      <footer className="footer">
        LeetCode Tracker — internal LeetCode tracking for Kalvium mentors and students.
      </footer>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  )
}
