# LeetCode Tracker

LeetCode streak and rank tracking for Kalvium mentors and students.

## Roles

- **Mentors** register with an `@kalvium.com` email, add their campus and role,
  create squads, upload student sheets (CSV with `name` and `email` columns),
  and link each student's LeetCode account to start tracking.
- **Students** register with an `@kalvium.community` email and can only view
  their own streak, rank within their squad, and solved counts.

Email domain and role rules are enforced server-side at signup, not just in the
UI.

## How it works

- Supabase Auth handles accounts; a database trigger assigns the role into
  protected app metadata based on the email domain.
- Row Level Security keeps every squad private to its mentor, and students can
  only read their own row via a secure function that computes their squad rank
  without exposing other students' data.
- LeetCode stats (current streak, longest streak, solved by difficulty) are
  fetched by a serverless function directly from LeetCode's public API, then
  stored per student. Mentors refresh per student or via the dashboard.
