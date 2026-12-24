import pg from "pg";
import bcrypt from "bcryptjs";

const { Pool } = pg;

const rawConnectionString = (process.env.DATABASE_URL || "").trim();
const isLocalDb =
  !rawConnectionString || /@(localhost|127\.0\.0\.1|db)(:|\/|$)/i.test(rawConnectionString);
const useSsl =
  process.env.DATABASE_SSL === "true" ||
  /sslmode=(require|verify-ca|verify-full)/i.test(rawConnectionString) ||
  (process.env.NODE_ENV === "production" &&
    !isLocalDb &&
    process.env.DATABASE_SSL !== "false");

// Strip sslmode from URL when passing explicit ssl config to avoid pg v9 deprecation warnings.
const sanitizeConnectionString = (url) => {
  if (!url || !useSsl) return url;
  try {
    const parsed = new URL(url);
    parsed.searchParams.delete("sslmode");
    return parsed.toString();
  } catch {
    return url;
  }
};

export const demoSeedingEnabled =
  process.env.SEED_DEMO_DATA !== undefined
    ? process.env.SEED_DEMO_DATA === "true"
    : process.env.NODE_ENV !== "production";

export const pool = new Pool({
  connectionString: sanitizeConnectionString(rawConnectionString),
  max: Number(process.env.PG_POOL_MAX) || 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error);
});

const TABLES_SQL = `
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'teacher', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS teachers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  subject text NOT NULL DEFAULT 'General',
  topics text[] NOT NULL DEFAULT '{}',
  rating numeric(3, 2) NOT NULL DEFAULT 0,
  rating_count integer NOT NULL DEFAULT 0,
  authenticity integer NOT NULL DEFAULT 90,
  bias integer NOT NULL DEFAULT 8,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  user_name text NOT NULL,
  user_email text,
  user_photo text,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  feedback text NOT NULL,
  class_grade text,
  section text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid REFERENCES teachers(id) ON DELETE CASCADE,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  type text NOT NULL DEFAULT 'video',
  subject text NOT NULL DEFAULT 'Classroom session',
  overall_rating numeric(3, 2) NOT NULL DEFAULT 0,
  improvement_percentage integer NOT NULL DEFAULT 0,
  metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
  text_analysis jsonb NOT NULL DEFAULT '{}'::jsonb,
  video_analysis jsonb NOT NULL DEFAULT '{}'::jsonb,
  syllabus_coverage jsonb NOT NULL DEFAULT '{}'::jsonb,
  timeline_narrative text,
  audio_analysis jsonb NOT NULL DEFAULT '{}'::jsonb,
  transcript_excerpt text,
  transcript text,
  video_metrics jsonb,
  analyzed_by text,
  user_role text,
  demo boolean NOT NULL DEFAULT false,
  ai_coach jsonb,
  ai_confidence numeric(4, 3),
  ai_run_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE reports ADD COLUMN IF NOT EXISTS transcript text;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS video_metrics jsonb;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS ai_coach jsonb;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS ai_confidence numeric(4, 3);
ALTER TABLE reports ADD COLUMN IF NOT EXISTS ai_run_id uuid;

CREATE TABLE IF NOT EXISTS ai_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type text NOT NULL CHECK (source_type IN ('transcript', 'event', 'rubric', 'report')),
  source_id text,
  teacher_id uuid REFERENCES teachers(id) ON DELETE CASCADE,
  report_id uuid REFERENCES reports(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL DEFAULT 0,
  content text NOT NULL,
  start_sec numeric(10, 2),
  end_sec numeric(10, 2),
  speaker text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  embedding vector(768) NOT NULL,
  content_tsv tsvector GENERATED ALWAYS AS (to_tsvector('simple', content)) STORED,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid REFERENCES teachers(id) ON DELETE SET NULL,
  report_id uuid REFERENCES reports(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'running',
  mode text,
  model text,
  stats jsonb NOT NULL DEFAULT '{}'::jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS ai_run_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES ai_runs(id) ON DELETE CASCADE,
  node text NOT NULL,
  status text NOT NULL,
  duration_ms integer NOT NULL DEFAULT 0,
  input jsonb,
  output jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES ai_runs(id) ON DELETE CASCADE,
  dimension text NOT NULL,
  chunk_id uuid REFERENCES ai_chunks(id) ON DELETE SET NULL,
  quote text NOT NULL,
  start_sec numeric(10, 2),
  end_sec numeric(10, 2),
  source_type text,
  relevance numeric(6, 4),
  supported boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_eval_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset text NOT NULL,
  metrics jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS coaching_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  report_id uuid REFERENCES reports(id) ON DELETE SET NULL,
  dimension text NOT NULL,
  label text,
  action text NOT NULL,
  baseline_score numeric(3, 1),
  baseline_confidence numeric(4, 3),
  target_score numeric(3, 1) NOT NULL DEFAULT 4,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'replaced')),
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS reviews_teacher_id_idx ON reviews (teacher_id);
CREATE INDEX IF NOT EXISTS reports_teacher_id_idx ON reports (teacher_id);
CREATE INDEX IF NOT EXISTS users_email_idx ON users (email);
CREATE INDEX IF NOT EXISTS ai_chunks_source_idx ON ai_chunks (source_type, source_id);
CREATE INDEX IF NOT EXISTS ai_chunks_report_idx ON ai_chunks (report_id);
CREATE INDEX IF NOT EXISTS ai_chunks_teacher_idx ON ai_chunks (teacher_id);
CREATE INDEX IF NOT EXISTS ai_chunks_tsv_idx ON ai_chunks USING gin (content_tsv);
CREATE INDEX IF NOT EXISTS ai_chunks_embedding_idx ON ai_chunks
  USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS ai_run_steps_run_idx ON ai_run_steps (run_id);
CREATE INDEX IF NOT EXISTS ai_evidence_run_idx ON ai_evidence (run_id);
CREATE INDEX IF NOT EXISTS coaching_goals_teacher_idx ON coaching_goals (teacher_id, status);
`;

export async function initDb() {
  try {
    await pool.query(TABLES_SQL);
  } catch (error) {
    if (String(error?.message || "").includes("vector")) {
      console.error(
        "pgvector extension is required. Use a PostgreSQL database with pgvector enabled (e.g. Neon, Supabase, or pgvector/pgvector:pg16)."
      );
    }
    throw error;
  }
  await seedDb();
}

const SEED_TEACHERS = [
  ["Dr. Ananya Sharma", "Physics", ["Mechanics", "Thermodynamics", "Waves"], 4.7, 42, 96, 7],
  ["Rohit Verma", "Computer Science", ["Python", "Data Structures", "Algorithms"], 4.4, 31, 92, 9],
  ["Meera Iyer", "Mathematics", ["Calculus", "Algebra", "Probability"], 4.8, 56, 98, 5],
  ["Arjun Nair", "Chemistry", ["Organic Chemistry", "Periodic Table"], 4.1, 24, 89, 12],
  ["Sara Khan", "English", ["Literature", "Grammar", "Creative Writing"], 4.6, 37, 94, 8],
  ["Vikram Rao", "Biology", ["Genetics", "Human Anatomy", "Ecology"], 4.3, 29, 91, 10],
];

const SEED_USERS = [
  ["demo@parikshak.ai", "demo123", "Demo Student", "student"],
  ["teacher@parikshak.ai", "teacher123", "Demo Teacher", "teacher"],
  ["admin@parikshak.ai", "admin123", "Demo Admin", "admin"],
];

const SEED_REVIEWS = [
  ["Dr. Ananya Sharma", "Aarav Mehta", "aarav@example.com", 5, "Explains difficult concepts with simple real-life examples. The class felt engaging throughout."],
  ["Dr. Ananya Sharma", "Isha Patel", "isha@example.com", 4, "Very clear board work. Would love a slightly slower pace during numerical problems."],
  ["Rohit Verma", "Kabir Singh", "kabir@example.com", 5, "Live coding examples made data structures easy to visualise. Doubts were answered patiently."],
  ["Meera Iyer", "Nisha Rao", "nisha@example.com", 5, "Step-by-step derivations and plenty of practice questions. Extremely helpful."],
];

const SEED_REPORT = {
  subject: "Rotational Motion",
  overall_rating: 4.5,
  improvement_percentage: 18,
  metrics: {
    clarity_score: 91,
    example_quality: 88,
    doubt_resolution: 84,
    student_engagement: 89,
    content_simplification: 86,
    "Areas to Improve": "Reduce reading from notes while introducing new derivations.",
    "Way to improve": "Pause for two seconds after each key idea and ask a quick check-for-understanding question.",
  },
  text_analysis: {
    semantic_parsing: "Students asked two conceptual doubts about torque direction.",
    syllabus_coverage: "Moment of inertia, torque and angular momentum were covered.",
    suitable_examples: "Used a door hinge and a spinning top to explain torque.",
    content_simplification: "Strong simplification with visual analogies.",
    doubt_resolution_quality: "Doubts were answered clearly with worked examples.",
  },
  video_analysis: {
    body_language_score: 87,
    visual_summary:
      "Confident posture, consistent eye contact and purposeful hand gestures. A short stretch of note reading appeared near the middle of the lesson.",
    rubric_breakdown: "Engagement: 89/100, Delivery: 86/100, Professionalism: 90/100",
  },
  syllabus_coverage: {
    covered_topics: ["Torque", "Moment of inertia", "Angular momentum"],
    missing_topics: ["Conservation of angular momentum"],
    score: 80,
    summary: "Most of the planned sequence was covered. Conservation laws can be reinforced next class.",
  },
  timeline_narrative:
    "The lesson opened with a quick recap, moved into a demonstration of torque, and closed with guided numerical practice.",
  audio_analysis: {
    interaction_summary: "Teacher-led explanation with two short student question breaks.",
    feedback: "Good vocal energy. Add brief pauses after questions to invite more student responses.",
    timeline: [
      { start: 0, end: 45, speaker: "Teacher", emotion: "Clear", content: "Recap of linear motion and introduction of torque." },
      { start: 45, end: 65, speaker: "Teacher", emotion: "Engaged", content: "Why does a door handle sit far from the hinge?" },
      { start: 65, end: 80, speaker: "Student", emotion: "Curious", content: "Because the distance changes the turning effect." },
      { start: 80, end: 170, speaker: "Teacher", emotion: "Encouraging", content: "Good reasoning. Let us connect it to the torque equation." },
      { start: 170, end: 240, speaker: "Teacher", emotion: "Clear", content: "Worked example on moment of inertia and guided practice." },
    ],
  },
  transcript:
    "Good morning everyone. Today we continue with rotational motion. First, let us recall that force alone does not explain rotation. Look at this example: a door handle is placed far from the hinge. Why does that make the door easier to open? I will wait three seconds for you to think. Now turn to your partner and discuss what changes when the handle is closer to the hinge. Good reasoning, thank you. The first step is to identify the force and the next step is to measure the perpendicular distance from the pivot. For example, if the force is applied at the edge, the torque is larger. How do you know that the direction of rotation changes when the force direction changes? Explain your answer to the class. Remember, torque depends on both force and distance. Next we will practice two numerical problems for five minutes, then we will share solutions and check for understanding.",
  video_metrics: {
    raw_duration: 300,
    events: [
      { time: "0:30", type: "Board work", desc: "Draws a door and labels the pivot" },
      { time: "1:10", type: "Gesture", desc: "Points to the distance from the hinge" },
      { time: "2:20", type: "Gaze", desc: "Checks the class while explaining torque" },
      { time: "3:40", type: "Board work", desc: "Writes the torque equation" },
    ],
  },
};

async function seedDb() {
  const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const adminPassword = (process.env.ADMIN_PASSWORD || "").trim();
  const adminName = (process.env.ADMIN_NAME || "Platform Admin").trim();
  if (adminEmail && adminPassword.length >= 6) {
    const hash = await bcrypt.hash(adminPassword, 10);
    await pool.query(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ($1, $2, $3, 'admin')
       ON CONFLICT (email) DO NOTHING`,
      [adminEmail, hash, adminName]
    );
  }

  if (!demoSeedingEnabled) {
    return;
  }

  for (const [email, password, fullName, role] of SEED_USERS) {
    const hash = await bcrypt.hash(password, 10);
    await pool.query(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO NOTHING`,
      [email, hash, fullName, role]
    );
  }

  const teacherCount = await pool.query("SELECT COUNT(*)::int AS count FROM teachers");
  if (teacherCount.rows[0].count === 0) {
    for (const teacher of SEED_TEACHERS) {
      await pool.query(
        `INSERT INTO teachers (name, subject, topics, rating, rating_count, authenticity, bias)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        teacher
      );
    }
  }

  const reviewCount = await pool.query("SELECT COUNT(*)::int AS count FROM reviews");
  if (reviewCount.rows[0].count === 0) {
    for (const [teacherName, userName, userEmail, rating, feedback] of SEED_REVIEWS) {
      await pool.query(
        `INSERT INTO reviews (teacher_id, user_name, user_email, rating, feedback)
         SELECT id, $2, $3, $4, $5 FROM teachers WHERE name = $1 LIMIT 1`,
        [teacherName, userName, userEmail, rating, feedback]
      );
    }
  }

  const reportCount = await pool.query("SELECT COUNT(*)::int AS count FROM reports");
  if (reportCount.rows[0].count === 0) {
    const teacher = await pool.query("SELECT id FROM teachers ORDER BY created_at LIMIT 1");
    if (teacher.rows.length) {
      const report = SEED_REPORT;
      await pool.query(
        `INSERT INTO reports (
           teacher_id, created_by, type, subject, overall_rating, improvement_percentage, metrics,
           text_analysis, video_analysis, syllabus_coverage, timeline_narrative,
           audio_analysis, transcript, video_metrics, analyzed_by, user_role, demo
         ) VALUES (
           $1,
           (SELECT id FROM users WHERE email = 'demo@parikshak.ai'),
           'video', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
           'Demo Student', 'student', true
         )`,
        [
          teacher.rows[0].id,
          report.subject,
          report.overall_rating,
          report.improvement_percentage,
          JSON.stringify(report.metrics),
          JSON.stringify(report.text_analysis),
          JSON.stringify(report.video_analysis),
          JSON.stringify(report.syllabus_coverage),
          report.timeline_narrative,
          JSON.stringify(report.audio_analysis),
          report.transcript,
          JSON.stringify(report.video_metrics),
        ]
      );
    }
  }

  await pool.query(
    `UPDATE reports
     SET created_by = (SELECT id FROM users WHERE email = 'demo@parikshak.ai')
     WHERE created_by IS NULL AND analyzed_by = 'Demo Student'`
  );

  await pool.query(
    `UPDATE reports
     SET transcript = COALESCE(transcript, $1),
         video_metrics = COALESCE(video_metrics, $2::jsonb),
         audio_analysis = CASE
           WHEN audio_analysis->'timeline' IS NULL THEN $3::jsonb
           ELSE audio_analysis
         END
     WHERE analyzed_by = 'Demo Student' AND subject = 'Rotational Motion'`,
    [
      SEED_REPORT.transcript,
      JSON.stringify(SEED_REPORT.video_metrics),
      JSON.stringify(SEED_REPORT.audio_analysis),
    ]
  );
}
