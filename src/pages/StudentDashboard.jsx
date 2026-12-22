import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { StatCard, EmptyState, Spinner } from '../components/ui'

export default function StudentDashboard({ profile, onProfileUpdate }) {
  const [row, setRow] = useState(null)
  const [loading, setLoading] = useState(true)
  const [username, setUsername] = useState(profile.leetcode_username || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const { data, error: err } = await supabase.rpc('get_my_student_row')
    if (!err) setRow(data && data.length ? data[0] : null)
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function handleSave(e) {
    e.preventDefault()
    setError('')
    setSaving(true)
    setSaved(false)
    try {
      const { error: err } = await supabase
        .from('profiles')
        .update({ leetcode_username: username || null })
        .eq('id', profile.id)
      if (err) throw err
      setSaved(true)
      onProfileUpdate({ ...profile, leetcode_username: username || null })
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <Spinner />

  const notTracked = !row

  return (
    <div className="dash">
      <header className="dash-head">
        <div>
          <h1>My progress</h1>
          <p className="muted">
            {profile.full_name || profile.email}
            {row?.squad_name ? ` · ${row.squad_name}` : profile.squad_name ? ` · ${profile.squad_name}` : ''}
          </p>
        </div>
      </header>

      <section className="card">
        <h2>LeetCode account</h2>
        {notTracked && (
          <p className="muted">
            Ask your mentor to add you to a squad and link your LeetCode account — once it&apos;s
            connected, your streak and rank show up here.
          </p>
        )}
        <form className="inline-form" onSubmit={handleSave}>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Your LeetCode username"
          />
          <button type="submit" className="btn btn-secondary" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </form>
        {saved && !error && <p className="inline-ok">Saved.</p>}
        {error && <p className="inline-error">{error}</p>}
      </section>

      {notTracked ? (
        <EmptyState
          title="Not tracked yet"
          description="Your mentor hasn't linked your LeetCode account yet. Check back soon."
        />
      ) : (
        <>
          <section className="stat-grid">
            <StatCard label="Current streak" value={`${row.current_streak} day${row.current_streak === 1 ? '' : 's'}`} tone="accent" />
            <StatCard label="Longest streak" value={`${row.max_streak} day${row.max_streak === 1 ? '' : 's'}`} />
            <StatCard label="Squad rank" value={row.squad_rank ? `#${row.squad_rank}` : '—'} hint={`out of ${row.squad_size} students`} tone="accent" />
            <StatCard label="Total solved" value={row.total_solved} />
          </section>

          <section className="card">
            <h2>Problems solved by difficulty</h2>
            <div className="stat-grid stat-grid-3">
              <StatCard label="Easy" value={row.easy_solved} tone="success" />
              <StatCard label="Medium" value={row.medium_solved} tone="warning" />
              <StatCard label="Hard" value={row.hard_solved} tone="error" />
            </div>
          </section>

          <p className="muted">
            Last updated{' '}
            {row.stats_fetched_at ? new Date(row.stats_fetched_at).toLocaleString() : 'never'}
          </p>
        </>
      )}
    </div>
  )
}
