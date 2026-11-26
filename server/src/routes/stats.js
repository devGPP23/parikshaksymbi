import { Router } from "express";
import { pool } from "../db.js";
import { toReport, toTeacher } from "../mappers.js";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    const [teachersCount, usersCount, reviewsCount, reportsCount] = await Promise.all([
      pool.query("SELECT COUNT(*)::int AS count FROM teachers"),
      pool.query("SELECT COUNT(*)::int AS count FROM users"),
      pool.query("SELECT COUNT(*)::int AS count FROM reviews"),
      pool.query("SELECT COUNT(*)::int AS count FROM reports"),
    ]);

    const average = await pool.query(
      "SELECT COALESCE(ROUND(AVG(rating)::numeric, 2), 0) AS average FROM teachers WHERE rating > 0"
    );

    const distribution = await pool.query(
      "SELECT rating, COUNT(*)::int AS count FROM reviews GROUP BY rating ORDER BY rating DESC"
    );
    const distributionMap = new Map(distribution.rows.map((row) => [row.rating, row.count]));
    const ratingDistribution = [5, 4, 3, 2, 1].map((rating) => ({
      rating,
      count: distributionMap.get(rating) || 0,
    }));

    const topTeachers = await pool.query(
      `SELECT * FROM teachers
       ORDER BY rating DESC, rating_count DESC, created_at ASC
       LIMIT 5`
    );

    const recentReports = await pool.query(
      `SELECT r.*, t.name AS teacher_name
       FROM reports r
       LEFT JOIN teachers t ON t.id = r.teacher_id
       ORDER BY r.created_at DESC
       LIMIT 8`
    );

    const trend = await pool.query(
      `SELECT to_char(d::date, 'Dy') AS label,
              COUNT(r.id)::int AS count
       FROM generate_series(current_date - interval '6 days', current_date, interval '1 day') d
       LEFT JOIN reports r ON r.created_at::date = d::date
       GROUP BY d
       ORDER BY d`
    );

    res.json({
      counts: {
        teachers: teachersCount.rows[0].count,
        users: usersCount.rows[0].count,
        reviews: reviewsCount.rows[0].count,
        reports: reportsCount.rows[0].count,
      },
      averageRating: Number(average.rows[0].average) || 0,
      ratingDistribution,
      topTeachers: topTeachers.rows.map(toTeacher),
      recentReports: recentReports.rows.map(toReport),
      trend: trend.rows.map((row) => ({ label: row.label.trim(), count: row.count })),
    });
  } catch (error) {
    next(error);
  }
});

export default router;
