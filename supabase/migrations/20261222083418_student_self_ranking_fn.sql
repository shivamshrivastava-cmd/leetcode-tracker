/*
# Student self-ranking function

1. New functions
- `get_my_student_row()` — SECURITY DEFINER, returns the calling student's
  tracking row plus their rank within their squad.
  - Matches the caller by email (profiles.email = students.email).
  - Rank is computed by highest total_solved within the same squad, computed
    server-side so students never read other students' rows directly.
  - Returns NULL (no rows) if the caller is not tracked as a student yet.
2. Security
- EXECUTE revoked from PUBLIC and anon, granted to authenticated only.
- The function filters strictly by the caller's own email; no data of other
  students is exposed beyond the caller's own rank number and squad size.
*/

CREATE OR REPLACE FUNCTION public.get_my_student_row()
RETURNS TABLE (
  student_id uuid,
  squad_name text,
  name text,
  leetcode_username text,
  current_streak integer,
  max_streak integer,
  easy_solved integer,
  medium_solved integer,
  hard_solved integer,
  total_solved integer,
  stats_fetched_at timestamptz,
  squad_rank bigint,
  squad_size bigint
)
LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public
AS $$
  WITH my AS (
    SELECT st.*, s.name AS squad_name_
    FROM students st
    JOIN squads s ON s.id = st.squad_id
    WHERE st.email = (SELECT p.email FROM profiles p WHERE p.id = auth.uid())
    LIMIT 1
  ),
  ranked AS (
    SELECT st.id, RANK() OVER (ORDER BY st.total_solved DESC, st.current_streak DESC) AS rnk
    FROM students st
    JOIN squads s ON s.id = st.squad_id
    WHERE s.id = (SELECT squad_id FROM my)
  )
  SELECT
    my.id,
    my.squad_name_,
    my.name,
    my.leetcode_username,
    my.current_streak,
    my.max_streak,
    my.easy_solved,
    my.medium_solved,
    my.hard_solved,
    my.total_solved,
    my.stats_fetched_at,
    ranked.rnk,
    (SELECT COUNT(*) FROM ranked)
  FROM my
  JOIN ranked ON ranked.id = my.id;
$$;

REVOKE EXECUTE ON FUNCTION public.get_my_student_row() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_student_row() TO authenticated;
