const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const LEETCODE_GRAPHQL = "https://leetcode.com/graphql";

const USER_QUERY = {
  query: `query getUserProfile($username: String!) {
    allQuestionsCount { difficulty count }
    matchedUser(username: $username) {
      username
      submitStats: submitStatsGlobal {
        acSubmissionNum { difficulty count }
      }
    }
  }`,
  variables: { username: "" },
};

const CALENDAR_QUERY = {
  query: `query getUserCalendar($username: String!, $year: Int!) {
    matchedUser(username: $username) {
      userCalendar(year: $year) {
        streak
        totalActiveDays
        submissionCalendar
      }
    }
  }`,
  variables: { username: "", year: new Date().getFullYear() },
};

function jsonError(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Accept a bare username, an @handle, or a full profile URL such as
// https://leetcode.com/u/username/ and reduce it to the username only.
function extractUsername(raw: string): string {
  let u = raw.trim();
  const urlMatch = u.match(/leetcode\.com\/(?:u|profile)\/([^/?#\s]+)/i);
  if (urlMatch) u = urlMatch[1];
  return u.replace(/^@+/, "").replace(/\/+$/, "").trim();
}

async function fetchLeetCode(username: string) {
  USER_QUERY.variables.username = username;
  CALENDAR_QUERY.variables.username = username;

  const headers = {
    "Content-Type": "application/json",
    Referer: `https://leetcode.com/u/${username}/`,
  };

  const [statsRes, calRes] = await Promise.all([
    fetch(LEETCODE_GRAPHQL, {
      method: "POST",
      headers,
      body: JSON.stringify(USER_QUERY),
    }),
    // Streak data is optional: if this request fails we still return solve
    // counts with a zero streak rather than failing the whole refresh.
    fetch(LEETCODE_GRAPHQL, {
      method: "POST",
      headers,
      body: JSON.stringify(CALENDAR_QUERY),
    }).catch(() => null),
  ]);

  if (!statsRes.ok) {
    throw new Error(
      statsRes.status === 404
        ? "LeetCode profile not found"
        : `LeetCode API request failed (status ${statsRes.status})`
    );
  }

  const statsData = await statsRes.json();
  const calData = calRes && calRes.ok ? await calRes.json().catch(() => null) : null;

  const all = statsData?.data?.allQuestionsCount;
  const user = statsData?.data?.matchedUser;
  const solved = user?.submitStats?.acSubmissionNum;
  const calendar = calData?.data?.matchedUser?.userCalendar;

  if (!user || !solved || !all) {
    const reason = statsData?.errors?.[0]?.message;
    if (reason) throw new Error(`LeetCode API error: ${reason}`);
    return { notFound: true as const };
  }

  const byDifficulty = (d: string) =>
    Number(solved.find((s: { difficulty: string }) => s.difficulty === d)?.count ?? 0);

  const total = byDifficulty("All");
  const currentStreak = Number(calendar?.streak ?? 0);
  const totalActiveDays = Number(calendar?.totalActiveDays ?? 0);

  // Approximate max streak from the daily submission calendar (longest run of
  // days with >= 1 submission). LeetCode's API does not expose it directly.
  const submissionCalendar: Record<string, number> = calendar?.submissionCalendar
    ? JSON.parse(calendar.submissionCalendar)
    : {};
  let maxStreak = 0;
  let run = 0;
  for (const day of Object.keys(submissionCalendar).sort((a, b) => Number(a) - Number(b))) {
    if (Number(submissionCalendar[day]) > 0) {
      run += 1;
      if (run > maxStreak) maxStreak = run;
    } else {
      run = 0;
    }
  }

  return {
    notFound: false as const,
    username: user.username,
    currentStreak,
    maxStreak: Math.max(maxStreak, currentStreak),
    totalActiveDays,
    easy: byDifficulty("Easy"),
    medium: byDifficulty("Medium"),
    hard: byDifficulty("Hard"),
    total,
    totalQuestions: Number(all.find((q: { difficulty: string }) => q.difficulty === "All")?.count ?? 0),
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    if (req.method === "POST") {
      const { username } = await req.json();
      if (!username || typeof username !== "string") {
        return jsonError("username is required", 400);
      }

      const extracted = extractUsername(username);
      if (!extracted) {
        return jsonError("username is required", 400);
      }

      const stats = await fetchLeetCode(extracted);
      if (stats.notFound) {
        return jsonError(
          `LeetCode profile "${extracted}" not found. Check that this is the username from the student's profile page (leetcode.com/u/username), not their display name or email.`,
          404
        );
      }

      return new Response(JSON.stringify(stats), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // POST is the only supported method beyond preflight.
    return jsonError("Method not allowed", 405);
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Unexpected error",
      500
    );
  }
});
