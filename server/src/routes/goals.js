import { Router } from "express";
import { z } from "zod";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";
import { isUuid, validateUuidParams } from "../validators.js";

const router = Router();

const toGoal = (row) => ({
  id: row.id,
  teacherId: row.teacher_id,
  teacherName: row.teacher_name || null,
  reportId: row.report_id,
  reportSubject: row.report_subject || null,
  dimension: row.dimension,
  label: row.label,
  action: row.action,
  baselineScore: row.baseline_score === null ? null : Number(row.baseline_score),
  baselineConfidence: row.baseline_confidence === null ? null : Number(row.baseline_confidence),
  targetScore: Number(row.target_score),
  status: row.status,
  dueDate: row.due_date,
  createdAt: row.created_at,
  completedAt: row.completed_at,
});

const createSchema = z.object({
  reportId: z.string().uuid(),
  dimension: z.string().min(1),
  action: z.string().trim().min(3).max(1000),
  targetScore: z.coerce.number().min(1).max(5).optional(),
  dueDate: z.string().optional(),
});

const updateSchema = z.object({
  status: z.enum(["active", "completed", "replaced"]),
});

router.get("/", requireAuth, async (req, res, next) => {
  try {
    const teacherId = req.query.teacherId;
    if (!isUuid(teacherId)) return res.status(400).json({ error: "A valid teacherId is required." });

    const result = await pool.query(
      `SELECT g.*, t.name AS teacher_name, r.subject AS report_subject
       FROM coaching_goals g
       JOIN teachers t ON t.id = g.teacher_id
       LEFT JOIN reports r ON r.id = g.report_id
       WHERE g.teacher_id = $1
       ORDER BY g.created_at DESC
       LIMIT 20`,
      [teacherId]
    );
    res.json({ goals: result.rows.map(toGoal) });
  } catch (error) {
    next(error);
  }
});

router.post("/", requireAuth, async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid goal." });
    }

    const reportResult = await pool.query(
      "SELECT id, teacher_id, ai_coach FROM reports WHERE id = $1",
      [parsed.data.reportId]
    );
    const report = reportResult.rows[0];
    if (!report) return res.status(404).json({ error: "Report not found." });
    if (!report.ai_coach) {
      return res.status(400).json({ error: "Run the grounded coach before setting a goal." });
    }

    const dimension = (report.ai_coach.dimensions || []).find(
      (item) => item.id === parsed.data.dimension
    );
    if (!dimension) {
      return res.status(400).json({ error: "Dimension not found in this report." });
    }
    if (dimension.score === null || dimension.insufficient) {
      return res.status(400).json({ error: "This dimension has insufficient evidence for a goal." });
    }

    await pool.query(
      `UPDATE coaching_goals
       SET status = 'replaced'
       WHERE teacher_id = $1 AND dimension = $2 AND status = 'active'`,
      [report.teacher_id, dimension.id]
    );

    const inserted = await pool.query(
      `INSERT INTO coaching_goals (
         teacher_id, created_by, report_id, dimension, label, action,
         baseline_score, baseline_confidence, target_score, due_date
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING *`,
      [
        report.teacher_id,
        req.user.id,
        report.id,
        dimension.id,
        dimension.label || dimension.id,
        parsed.data.action,
        dimension.score,
        dimension.confidence ?? null,
        parsed.data.targetScore || Math.max(4, dimension.score + 1),
        parsed.data.dueDate || null,
      ]
    );

    return res.status(201).json({ goal: toGoal(inserted.rows[0]) });
  } catch (error) {
    return next(error);
  }
});

router.patch("/:id", validateUuidParams("id"), requireAuth, async (req, res, next) => {
  try {
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid status." });
    }

    const existing = await pool.query(
      "SELECT id, created_by FROM coaching_goals WHERE id = $1",
      [req.params.id]
    );
    if (!existing.rows.length) return res.status(404).json({ error: "Goal not found." });
    if (existing.rows[0].created_by !== req.user.id && req.user.role !== "admin") {
      return res.status(403).json({ error: "You can only update your own goal." });
    }

    const updated = await pool.query(
      `UPDATE coaching_goals
       SET status = $1, completed_at = CASE WHEN $1 = 'completed' THEN now() ELSE NULL END
       WHERE id = $2 RETURNING *`,
      [parsed.data.status, req.params.id]
    );
    return res.json({ goal: toGoal(updated.rows[0]) });
  } catch (error) {
    return next(error);
  }
});

export default router;
