import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";
import { toReport } from "../mappers.js";

const router = Router();

router.get("/reports", requireAuth, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT r.*, t.name AS teacher_name
       FROM reports r
       LEFT JOIN teachers t ON t.id = r.teacher_id
       WHERE r.created_by = $1
       ORDER BY r.created_at DESC`,
      [req.user.id]
    );
    res.json({ reports: result.rows.map(toReport) });
  } catch (error) {
    next(error);
  }
});

export default router;
