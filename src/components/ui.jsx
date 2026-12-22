export function Logo() {
  return (
    <div className="logo">
      <span className="logo-mark">L</span>
      <span className="logo-text">LeetCode<span className="logo-accent">Tracker</span></span>
    </div>
  )
}

export function StatCard({ label, value, hint, tone = 'default' }) {
  return (
    <div className={`stat-card stat-${tone}`}>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  )
}

export function StreakBadge({ value }) {
  if (!value) return <span className="badge badge-muted">No streak</span>
  return (
    <span className="badge badge-fire">
      {value} day{value === 1 ? '' : 's'}
    </span>
  )
}

export function RoleBadge({ role }) {
  return (
    <span className={`badge ${role === 'mentor' ? 'badge-mentor' : 'badge-student'}`}>
      {role === 'mentor' ? 'Mentor' : 'Student'}
    </span>
  )
}

export function EmptyState({ title, description }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">◎</div>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  )
}

export function Spinner() {
  return (
    <div className="spinner-wrap">
      <div className="spinner" />
    </div>
  )
}
