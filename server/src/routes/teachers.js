import { Router } from "express";
import { z } from "zod";
import { pool } from "../db.js";
import { requireAuth, requireRole } from "../auth.js";
import { toReport, toReview, toTeacher } from "../mappers.js";
import { validateUuidParams } from "../validators.js";

const router = Router();

const teacherSchema = z.object({
  name: z.string().trim().min(1, "Teacher name is required.").max(120),
  subject: z.string().trim().max(120).optional().default("General"),
  topics: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
});

const reviewSchema = z.object({
  rating: z.coerce
    .number()
    .min(1, "Rating must be between 1 and 5.")
    .max(5, "Rating must be between 1 and 5.")
    .transform((value) => Math.min(5, Math.max(1, Math.round(value)))),
  feedback: z.string().trim().min(3, "Write a short review.").max(2000),
  classGrade: z.string().trim().max(20).optional(),
  section: z.string().trim().max(20).optional(),
});

const reportSchema = z.object({
  type: z.enum(["video", "audio", "transcript"]).optional().default("video"),
  subject: z.string().trim().max(160).optional().default("Classroom session"),
  overall_rating: z.coerce.number().min(0).max(5).optional().default(0),
  improvement_percentage: z.coerce.number().int().min(0).max(100).optional().default(0),
  metrics: z.record(z.unknown()).optional().default({}),
  text_analysis: z.record(z.unknown()).optional().default({}),
  video_analysis: z.record(z.unknown()).optional().default({}),
  syllabus_coverage: z.record(z.unknown()).optional().default({}),
  timeline_narrative: z.string().max(10000).nullable().optional(),
  audio_analysis: z.record(z.unknown()).optional().default({}),
  transcript_excerpt: z.string().max(4000).nullable().optional(),
  transcript: z.string().max(200000).nullable().optional(),
  videoMetrics: z.record(z.unknown()).nullable().optional(),
  video_metrics: z.record(z.unknown()).nullable().optional(),
  analyzedBy: z.string().trim().max(120).optional(),
  userRole: z.string().trim().max(40).optional(),
  demo: z.boolean().optional().default(false),
});

const firstIssue = (error) =>
  error?.issues?.[0]?.message || "Please check the submitted values.";

router.get("/", async (_req, res, next) => {
  try {
    const result = await pool.query(
      "SELECT * FROM teachers ORDER BY rating DESC, created_at DESC"
    );
    res.json({ teachers: result.rows.map(toTeacher) });
  } catch (error) {
    next(error);
  }
});

router.post("/", requireRole("admin"), async (req, res, next) => {
  try {
    const parsed = teacherSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }
    const { name, subject, topics } = parsed.data;
    const sanitizedTopics =
      topics && topics.length ? topics : subject && subject !== "General" ? [subject] : ["General"];

    const result = await pool.query(
      `INSERT INTO teachers (name, subject, topics, rating, rating_count, authenticity, bias)
       VALUES ($1, $2, $3, 0, 0, $4, $5)
       RETURNING *`,
      [name, subject || "General", sanitizedTopics, 92, 8]
    );
    return res.status(201).json({ teacher: toTeacher(result.rows[0]) });
  } catch (error) {
    return next(error);
  }
});

router.post("/resolve", requireAuth, async (req, res, next) => {
  try {
    const parsed = teacherSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }
    const { name, subject } = parsed.data;
    const existing = await pool.query(
      "SELECT * FROM teachers WHERE lower(name) = lower($1) LIMIT 1",
      [name]
    );
    if (existing.rows.length) {
      return res.json({ teacher: toTeacher(existing.rows[0]) });
    }

    const topics = subject && subject !== "General" ? [subject] : ["General"];
    const result = await pool.query(
      `INSERT INTO teachers (name, subject, topics, rating, rating_count, authenticity, bias)
       VALUES ($1, $2, $3, 0, 0, $4, $5)
       RETURNING *`,
      [name, subject || "General", topics, 92, 8]
    );
    return res.status(201).json({ teacher: toTeacher(result.rows[0]) });
  } catch (error) {
    return next(error);
  }
});

const teacherUpdateSchema = z
  .object({
    name: z.string().trim().min(1, "Teacher name is required.").max(120).optional(),
    subject: z.string().trim().min(1).max(120).optional(),
    topics: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "Nothing to update.");

const recalcTeacherRating = async (teacherId) => {
  await pool.query(
    `UPDATE teachers SET
       rating = COALESCE((SELECT ROUND(AVG(rating)::numeric, 2) FROM reviews WHERE teacher_id = $1), 0),
       rating_count = (SELECT COUNT(*) FROM reviews WHERE teacher_id = $1)
     WHERE id = $1`,
    [teacherId]
  );
};

router.patch("/:id", validateUuidParams("id"), requireRole("admin"), async (req, res, next) => {
  try {
    const parsed = teacherUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }

    const existing = await pool.query("SELECT * FROM teachers WHERE id = $1", [req.params.id]);
    if (!existing.rows.length) {
      return res.status(404).json({ error: "Teacher not found." });
    }

    const current = existing.rows[0];
    const nextTeacher = {
      name: parsed.data.name ?? current.name,
      subject: parsed.data.subject ?? current.subject,
      topics: parsed.data.topics ?? current.topics,
    };

    const updated = await pool.query(
      "UPDATE teachers SET name = $1, subject = $2, topics = $3 WHERE id = $4 RETURNING *",
      [nextTeacher.name, nextTeacher.subject, nextTeacher.topics, req.params.id]
    );
    return res.json({ teacher: toTeacher(updated.rows[0]) });
  } catch (error) {
    return next(error);
  }
});

router.delete("/:id", validateUuidParams("id"), requireRole("admin"), async (req, res, next) => {
  try {
    const deleted = await pool.query("DELETE FROM teachers WHERE id = $1 RETURNING id", [
      req.params.id,
    ]);
    if (!deleted.rows.length) {
      return res.status(404).json({ error: "Teacher not found." });
    }
    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

router.get("/:id/reviews", validateUuidParams("id"), async (req, res, next) => {
  try {
    const result = await pool.query(
      "SELECT * FROM reviews WHERE teacher_id = $1 ORDER BY created_at DESC",
      [req.params.id]
    );
    res.json({ reviews: result.rows.map(toReview) });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/reviews", validateUuidParams("id"), requireAuth, async (req, res, next) => {
  try {
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }
    const teacherCheck = await pool.query("SELECT id FROM teachers WHERE id = $1", [req.params.id]);
    if (!teacherCheck.rows.length) {
      return res.status(404).json({ error: "Teacher not found." });
    }

    const { rating, feedback, classGrade, section } = parsed.data;
    const inserted = await pool.query(
      `INSERT INTO reviews (
         teacher_id, user_id, user_name, user_email, user_photo, rating, feedback, class_grade, section
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        req.params.id,
        req.user.id,
        req.user.full_name,
        req.user.email,
        null,
        rating,
        feedback,
        classGrade || null,
        section || null,
      ]
    );

    await recalcTeacherRating(req.params.id);

    return res.status(201).json({ review: toReview(inserted.rows[0]) });
  } catch (error) {
    return next(error);
  }
});

router.delete(
  "/:id/reviews/:reviewId",
  validateUuidParams("id", "reviewId"),
  requireAuth,
  async (req, res, next) => {
    try {
      const review = await pool.query(
        "SELECT id, user_id FROM reviews WHERE id = $1 AND teacher_id = $2",
        [req.params.reviewId, req.params.id]
      );
      if (!review.rows.length) {
        return res.status(404).json({ error: "Review not found." });
      }
      if (review.rows[0].user_id !== req.user.id && req.user.role !== "admin") {
        return res.status(403).json({ error: "You can only delete your own review." });
      }

      await pool.query("DELETE FROM reviews WHERE id = $1", [req.params.reviewId]);
      await recalcTeacherRating(req.params.id);
      return res.json({ ok: true });
    } catch (error) {
      return next(error);
    }
  }
);

router.get("/:id/reports", validateUuidParams("id"), async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT r.*, t.name AS teacher_name
       FROM reports r
       LEFT JOIN teachers t ON t.id = r.teacher_id
       WHERE r.teacher_id = $1
       ORDER BY r.created_at DESC`,
      [req.params.id]
    );
    res.json({ reports: result.rows.map(toReport) });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/reports", validateUuidParams("id"), requireAuth, async (req, res, next) => {
  try {
    const parsed = reportSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }

    const teacherCheck = await pool.query("SELECT id, name FROM teachers WHERE id = $1", [
      req.params.id,
    ]);
    if (!teacherCheck.rows.length) {
      return res.status(404).json({ error: "Teacher not found." });
    }

    const body = parsed.data;
    const inserted = await pool.query(
      `INSERT INTO reports (
         teacher_id, created_by, type, subject, overall_rating, improvement_percentage,
         metrics, text_analysis, video_analysis, syllabus_coverage, timeline_narrative,
         audio_analysis, transcript_excerpt, transcript, video_metrics, analyzed_by, user_role, demo
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       RETURNING *`,
      [
        req.params.id,
        req.user.id,
        body.type,
        body.subject,
        body.overall_rating,
        body.improvement_percentage,
        JSON.stringify(body.metrics || {}),
        JSON.stringify(body.text_analysis || {}),
        JSON.stringify(body.video_analysis || {}),
        JSON.stringify(body.syllabus_coverage || {}),
        body.timeline_narrative || null,
        JSON.stringify(body.audio_analysis || {}),
        body.transcript_excerpt || null,
        body.transcript || null,
        JSON.stringify(body.videoMetrics || body.video_metrics || {}),
        body.analyzedBy || req.user.full_name,
        req.user.role,
        Boolean(body.demo),
      ]
    );

    return res.status(201).json({
      report: toReport({
        ...inserted.rows[0],
        teacher_name: teacherCheck.rows[0].name,
      }),
    });
  } catch (error) {
    return next(error);
  }
});

router.get(
  "/:id/reports/:reportId",
  validateUuidParams("id", "reportId"),
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT r.*, t.name AS teacher_name
         FROM reports r
         LEFT JOIN teachers t ON t.id = r.teacher_id
         WHERE r.id = $1 AND r.teacher_id = $2`,
        [req.params.reportId, req.params.id]
      );
      if (!result.rows.length) {
        return res.status(404).json({ error: "Report not found." });
      }
      return res.json({ report: toReport(result.rows[0]) });
    } catch (error) {
      return next(error);
    }
  }
);

router.delete(
  "/:id/reports/:reportId",
  validateUuidParams("id", "reportId"),
  requireAuth,
  async (req, res, next) => {
    try {
      const report = await pool.query(
        "SELECT id, created_by FROM reports WHERE id = $1 AND teacher_id = $2",
        [req.params.reportId, req.params.id]
      );
      if (!report.rows.length) {
        return res.status(404).json({ error: "Report not found." });
      }
      if (report.rows[0].created_by !== req.user.id && req.user.role !== "admin") {
        return res.status(403).json({ error: "You can only delete reports you created." });
      }

      await pool.query("DELETE FROM reports WHERE id = $1", [req.params.reportId]);
      return res.json({ ok: true });
    } catch (error) {
      return next(error);
    }
  }
);

export default router;
