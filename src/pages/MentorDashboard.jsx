import { useEffect, useState } from 'react'
import Papa from 'papaparse'
import { supabase, LEETCODE_STATS_URL } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'

async function fetchLeetCodeStats(username) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Not signed in')

  const res = await fetch(LEETCODE_STATS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ username }),
  })

  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`)
  return body
}

function AddStudentForm({ squad, onAdded }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [username, setUsername] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const { error } = await supabase.from('students').insert({
        squad_id: squad.id,
        name,
        email: email.toLowerCase(),
        leetcode_username: username || null,
      })
      if (error) throw error
      setName('')
      setEmail('')
      setUsername('')
      onAdded()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="inline-form" onSubmit={handleSubmit}>
      <input
        type="text"
        placeholder="Student name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
      />
      <input
        type="email"
        placeholder="student@kalvium.community"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      <input
        type="text"
        placeholder="LeetCode username (optional)"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
      />
      <button type="submit" className="btn btn-secondary" disabled={busy}>
        {busy ? 'Adding…' : 'Add'}
      </button>
      {error && <span className="inline-error">{error}</span>}
    </form>
  )
}

function StudentRow({ student, onChanged }) {
  const [username, setUsername] = useState(student.leetcode_username || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function saveUsername(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const { error } = await supabase
        .from('students')
        .update({ leetcode_username: username || null })
        .eq('id', student.id)
      if (error) throw error
      onChanged()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function refreshStats() {
    setError('')
    if (!student.leetcode_username) {
      setError('Add a LeetCode username first')
      return
    }
    setBusy(true)
    try {
      const stats = await fetchLeetCodeStats(student.leetcode_username)
      const { error } = await supabase
        .from('students')
        .update({
          leetcode_username: stats.username,
          current_streak: stats.currentStreak,
          max_streak: stats.maxStreak,
          easy_solved: stats.easy,
          medium_solved: stats.medium,
          hard_solved: stats.hard,
          total_solved: stats.total,
          stats_fetched_at: new Date().toISOString(),
        })
        .eq('id', student.id)
      if (error) throw error

      await supabase.from('stat_snapshots').insert({
        student_id: student.id,
        current_streak: stats.currentStreak,
        max_streak: stats.maxStreak,
        total_solved: stats.total,
      })

      onChanged()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function removeStudent() {
    setError('')
    const { error } = await supabase.from('students').delete().eq('id', student.id)
    if (error) setError(error.message)
    else onChanged()
  }

  return (
    <tr>
      <td>{student.name}</td>
      <td className="cell-muted">{student.email}</td>
      <td>
        <form className="cell-form" onSubmit={saveUsername}>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="leetcode username"
          />
          <button type="submit" className="btn btn-ghost" disabled={busy}>Save</button>
        </form>
      </td>
      <td><span className="badge badge-fire">{student.current_streak}d</span></td>
      <td>{student.max_streak}d</td>
      <td>{student.total_solved}</td>
      <td>
        <div className="cell-actions">
          <button type="button" className="btn btn-ghost" onClick={refreshStats} disabled={busy}>
            {busy ? '…' : 'Refresh'}
          </button>
          <button type="button" className="btn btn-danger-ghost" onClick={removeStudent}>
            Remove
          </button>
        </div>
      </td>
      {error && <td className="inline-error">{error}</td>}
    </tr>
  )
}

function SquadCard({ squad, onChanged }) {
  const [students, setStudents] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [importMsg, setImportMsg] = useState('')
  const [importErr, setImportErr] = useState('')

  async function loadStudents() {
    const { data, error } = await supabase
      .from('students')
      .select('*')
      .eq('squad_id', squad.id)
      .order('name')
    if (!error && data) setStudents(data)
    setLoaded(true)
  }

  useEffect(() => {
    loadStudents()
  }, [])

  function handleSheet(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setImportErr('')
    setImportMsg('')

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async ({ data }) => {
        const rows = data
          .map((r) => ({
            name: (r.name || r.Name || r['Student Name'] || '').trim(),
            email: (r.email || r.Email || r['Email ID'] || r['Email Id'] || '').trim().toLowerCase(),
          }))
          .filter((r) => r.name && r.email)

        if (!rows.length) {
          setImportErr('No usable rows found. Expected columns: name, email')
          return
        }

        const { error } = await supabase
          .from('students')
          .upsert(
            rows.map((r) => ({ ...r, squad_id: squad.id })),
            { onConflict: 'squad_id,email', ignoreDuplicates: true }
          )
        if (error) setImportErr(error.message)
        else setImportMsg(`Imported ${rows.length} student(s).`)
        loadStudents()
      },
      error: (err) => setImportErr(err.message),
    })
    e.target.value = ''
  }

  return (
    <div className="squad-card">
      <div className="squad-head">
        <div>
          <h3>{squad.name}</h3>
          <p className="squad-meta">{squad.campus}</p>
        </div>
        <label className="btn btn-secondary btn-file">
          Upload sheet
          <input type="file" accept=".csv" hidden onChange={handleSheet} />
        </label>
      </div>

      {(importMsg || importErr) && (
        <p className={importErr ? 'inline-error' : 'inline-ok'}>{importErr || importMsg}</p>
      )}

      {loaded && students.length === 0 && (
        <p className="squad-empty">
          No students yet. Upload a CSV sheet (columns: name, email) or add one below.
        </p>
      )}

      {students.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>LeetCode account</th>
                <th>Streak</th>
                <th>Max</th>
                <th>Solved</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <StudentRow key={s.id} student={s} onChanged={loadStudents} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AddStudentForm squad={squad} onAdded={loadStudents} />
    </div>
  )
}

export default function MentorDashboard({ profile, onProfileUpdate }) {
  const [squads, setSquads] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [newSquad, setNewSquad] = useState('')
  const [error, setError] = useState('')

  async function loadSquads() {
    const { data, error } = await supabase
      .from('squads')
      .select('*')
      .order('created_at')
    if (!error && data) setSquads(data)
    setLoaded(true)
  }

  useEffect(() => {
    loadSquads()
  }, [])

  async function addSquad(e) {
    e.preventDefault()
    setError('')
    const { data, error: err } = await supabase
      .from('squads')
      .insert({ name: newSquad, campus: profile.campus || 'Unspecified' })
      .select()
      .maybeSingle()
    if (err) setError(err.message)
    else {
      setNewSquad('')
      loadSquads()
    }
  }

  async function saveProfileFields(e) {
    e.preventDefault()
    const form = e.currentTarget
    const campus = form.campus.value
    const mentor_role = form.mentor_role.value
    const { error: err } = await supabase
      .from('profiles')
      .update({ campus, mentor_role })
      .eq('id', profile.id)
    if (!err) onProfileUpdate({ ...profile, campus, mentor_role })
  }

  return (
    <div className="dash">
      <header className="dash-head">
        <div>
          <h1>Mentor dashboard</h1>
          <p className="muted">
            Welcome, {profile.full_name || profile.email}
            {profile.campus ? ` · ${profile.campus}` : ''}
          </p>
        </div>
      </header>

      <section className="card">
        <h2>Your details</h2>
        <form className="inline-form" onSubmit={saveProfileFields}>
          <input name="campus" defaultValue={profile.campus || ''} placeholder="Campus name" />
          <input
            name="mentor_role"
            defaultValue={profile.mentor_role || ''}
            placeholder="Your role (e.g. Academic Mentor)"
          />
          <button type="submit" className="btn btn-secondary">Save</button>
        </form>
      </section>

      <section className="card">
        <h2>Squads</h2>
        <form className="inline-form" onSubmit={addSquad}>
          <input
            type="text"
            value={newSquad}
            onChange={(e) => setNewSquad(e.target.value)}
            placeholder="New squad name, e.g. Squad Nova"
            required
          />
          <button type="submit" className="btn btn-primary">Add squad</button>
        </form>
        {error && <p className="inline-error">{error}</p>}

        {loaded && squads.length === 0 && (
          <p className="muted">No squads yet. Create one above to start adding students.</p>
        )}

        {squads.map((sq) => (
          <SquadCard key={sq.id} squad={sq} onChanged={loadSquads} />
        ))}
      </section>
    </div>
  )
}
