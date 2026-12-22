# Project memory

## Product intent & audience

- **KalviumTrack**: internal LeetCode tracking app for edtech company Kalvium. Audience: campus mentors (academic mentors, placement coordinators) and their students.
- Mentors track students' LeetCode activity (streaks, problems solved) per squad; students view only their own stats and squad rank.

## Brand personality & voice

- Kalvium-branded, professional but energetic edtech tone; app titled "KalviumTrack".

## Visual design & UX direction

- Kalvium-themed stylesheet applied across auth screens, mentor dashboard, and student dashboard; custom fonts and favicon set in HTML shell.
- Dashboard patterns: squad tables for mentors (per-student stats + refresh action), stat cards and badges for streaks/difficulty breakdowns on student view.

## Decisions, constraints & rationale

- Stack: Vite + React + Supabase (auth, DB, edge functions).
- Role gating by email domain, enforced **server-side in the database** (signup trigger), not just UI: mentors = `@kalvium.com`, students = `@kalvium.community` (view-only permission).
- Mentor registration captures campus name and role; mentors manage multiple squads.
- Onboarding flow: create squad → upload CSV sheet (student name + email; duplicates skipped) → add each student's LeetCode username → refresh to pull stats.
- LeetCode stats fetched via server-side edge function calling LeetCode's public GraphQL API (browser never calls it directly); includes current/longest streak and solves by difficulty. Nonexistent usernames surface a clear error on refresh.
- LeetCode input forgiveness: username field accepts full profile URLs, @handles, or plain usernames — the app extracts the username. On refresh, the canonical username returned by LeetCode is saved back to the record so pasted URLs self-correct. "That user does not exist" almost always means a display name/email/link part was entered instead of the exact username; error copy now instructs using the segment after `/u/` in the profile URL.
- LeetCode's public API no longer exposes global rank for most profiles → rank is computed as position **within the student's squad** (by total solved, then streak).
- Privacy/RLS: squads private to their mentor; students can read only their own record. Student rank computed by a server-side function returning only the number, so no other students' rows are exposed.
- Data loads in dashboards must run in effects, not during render (fixed correctness issue).
- Edge function resilience (fixed bug): GraphQL variables must be declared in the operation — the streak/calendar query previously used an undeclared `$year` variable, causing LeetCode 400s. Treat **streak data as optional**: if that request fails, refresh still succeeds with solve counts and a zero streak rather than a fatal generic "LeetCode API request failed".
- Error messages from the LeetCode fetch must be specific (profile not found vs LeetCode-side error vs network failure) instead of one generic message.

## Open questions & assumptions

- Assumed CSV format with name + email columns; column mapping flexibility unconfirmed.
- Squad-rank ranking criteria (total solved, then streak) may need tuning per mentor feedback.
- Streak data reliability depends on LeetCode's public API; no confirmed fallback if it changes (now degrades gracefully to zero streak).
- Some student profiles may be private or under different usernames; if URL-paste lookup still fails, mentors must ask the student for their exact username — no automated resolution yet.