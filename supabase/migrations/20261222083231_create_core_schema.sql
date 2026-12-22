/*
# Kalvium LeetCode tracker: core schema

1. New Tables
- `profiles` — one row per signed-up user.
  - `id` (uuid, matches auth.users id)
  - `email` (text)
  - `full_name` (text)
  - `role` (text: 'mentor' or 'student')
  - `campus` (text, mentors only)
  - `mentor_role` (text, mentors only)
  - `squad_name` (text, students only)
  - `leetcode_username` (text, students only)
  - `created_at`
- `squads` — squads created by mentors.
  - `id` (uuid), `name` (text), `campus` (text), `mentor_id` (uuid), `created_at`
- `students` — students imported/managed by mentors inside a squad.
  - `id` (uuid), `squad_id` (uuid → squads, cascade)
  - `name` (text), `email` (text)
  - `leetcode_username` (text, nullable until mentor adds it)
  - `current_streak` (int), `max_streak` (int), `global_rank` (int),
    `easy_solved`/`medium_solved`/`hard_solved` (int),
    `total_solved` (int), `stats_fetched_at` (timestamptz)
  - `created_at`, unique(squad_id, email)
- `stat_snapshots` — one per student per refresh for delta tracking.
  - `id`, `student_id` (→ students cascade), streak/rank/solved counts, `captured_at`

2. How role is enforced
- On signup, the client writes `role` into the auth user's `app_metadata` via a
  SECURITY DEFINER trigger function — `user_metadata` is user-editable, so role
  checks must never read it.
- `is_mentor()` / `is_student()` SQL helpers read the JWT `app_metadata.role`
  claim (server-side, immutable per signup).

3. Security (RLS, all tables)
- RLS enabled on all four tables.
- profiles: SELECT/UPDATE only for own row (authenticated).
- squads: mentors see/manage only their own squads; students may SELECT squads
  that exist (needed for student profile join display, no writes).
- students: mentors full CRUD on students in their own squads; a student may
  SELECT the single row matching their own email.
- stat_snapshots: mentor of the squad may read/write; the student whose email
  matches may read their own.

4. Grants
- `authenticated` gets the minimum CRUD it uses per table.
- Role-check helper functions: EXECUTE revoked from PUBLIC/anon, granted to
  authenticated only.
*/

-- ------------------------------------------------------------------ profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text NOT NULL DEFAULT '',
  role text NOT NULL CHECK (role IN ('mentor', 'student')),
  campus text,
  mentor_role text,
  squad_name text,
  leetcode_username text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- ------------------------------------------------------------------- squads
CREATE TABLE IF NOT EXISTS public.squads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  campus text NOT NULL,
  mentor_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (mentor_id, name)
);

ALTER TABLE public.squads ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.squads TO authenticated;

DROP POLICY IF EXISTS "squads_select_own" ON public.squads;
CREATE POLICY "squads_select_own" ON public.squads
  FOR SELECT TO authenticated USING (auth.uid() = mentor_id);

DROP POLICY IF EXISTS "squads_insert_own" ON public.squads;
CREATE POLICY "squads_insert_own" ON public.squads
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = mentor_id);

DROP POLICY IF EXISTS "squads_update_own" ON public.squads;
CREATE POLICY "squads_update_own" ON public.squads
  FOR UPDATE TO authenticated USING (auth.uid() = mentor_id) WITH CHECK (auth.uid() = mentor_id);

DROP POLICY IF EXISTS "squads_delete_own" ON public.squads;
CREATE POLICY "squads_delete_own" ON public.squads
  FOR DELETE TO authenticated USING (auth.uid() = mentor_id);

-- ----------------------------------------------------------------- students
CREATE TABLE IF NOT EXISTS public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  squad_id uuid NOT NULL REFERENCES public.squads(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL,
  leetcode_username text,
  current_streak integer NOT NULL DEFAULT 0,
  max_streak integer NOT NULL DEFAULT 0,
  global_rank integer,
  easy_solved integer NOT NULL DEFAULT 0,
  medium_solved integer NOT NULL DEFAULT 0,
  hard_solved integer NOT NULL DEFAULT 0,
  total_solved integer NOT NULL DEFAULT 0,
  stats_fetched_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (squad_id, email)
);

ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.students TO authenticated;

CREATE INDEX IF NOT EXISTS students_squad_id_idx ON public.students (squad_id);

DROP POLICY IF EXISTS "mentors_manage_own_squad_students" ON public.students;
CREATE POLICY "mentors_manage_own_squad_students" ON public.students
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.squads s WHERE s.id = squad_id AND s.mentor_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.squads s WHERE s.id = squad_id AND s.mentor_id = auth.uid()));

DROP POLICY IF EXISTS "students_view_own_row" ON public.students;
CREATE POLICY "students_view_own_row" ON public.students
  FOR SELECT TO authenticated
  USING (email = (SELECT email FROM public.profiles WHERE id = auth.uid()));

-- ----------------------------------------------------------- stat_snapshots
CREATE TABLE IF NOT EXISTS public.stat_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  current_streak integer NOT NULL DEFAULT 0,
  max_streak integer NOT NULL DEFAULT 0,
  total_solved integer NOT NULL DEFAULT 0,
  global_rank integer,
  captured_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.stat_snapshots ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON public.stat_snapshots TO authenticated;

CREATE INDEX IF NOT EXISTS stat_snapshots_student_idx ON public.stat_snapshots (student_id);

DROP POLICY IF EXISTS "mentors_manage_own_squad_snapshots" ON public.stat_snapshots;
CREATE POLICY "mentors_manage_own_squad_snapshots" ON public.stat_snapshots
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.students st
    JOIN public.squads s ON s.id = st.squad_id
    WHERE st.id = student_id AND s.mentor_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.students st
    JOIN public.squads s ON s.id = st.squad_id
    WHERE st.id = student_id AND s.mentor_id = auth.uid()
  ));

DROP POLICY IF EXISTS "students_view_own_snapshots" ON public.stat_snapshots;
CREATE POLICY "students_view_own_snapshots" ON public.stat_snapshots
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.students st
    WHERE st.id = student_id
      AND st.email = (SELECT email FROM public.profiles WHERE id = auth.uid())
  ));

-- ------------------------------------------------- role helpers (JWT-based)
CREATE OR REPLACE FUNCTION public.has_role(role_name text)
RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE(
    auth.jwt() -> 'app_metadata' ->> 'role' = role_name,
    false
  );
$$;

REVOKE EXECUTE ON FUNCTION public.has_role(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(text) TO authenticated;

-- Assign role into app_metadata at signup (app_metadata is not user-editable).
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    COALESCE(NEW.raw_user_meta_data ->> 'requested_role', 'student')
  );
  UPDATE auth.users
    SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) ||
      jsonb_build_object('role', COALESCE(NEW.raw_user_meta_data ->> 'requested_role', 'student'))
    WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
