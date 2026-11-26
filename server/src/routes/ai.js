import { Router } from "express";
import { z } from "zod";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";
import { AI_MODE, CHAT_MODEL, llmEnabled } from "../ai/config.js";
import { embeddingInfo } from "../ai/embeddings.js";
import { getRunTrace, runCoachAgent } from "../ai/agent.js";
import { voiceFeedbackWithLLM } from "../ai/llm.js";
import {
  SARVAM_STT_MODEL,
  SARVAM_TTS_MODEL,
  SARVAM_TTS_SPEAKER,
  sarvamEnabled,
  synthesizeSpeech,
  transcribeSpeech,
} from "../ai/sarvam.js";

const router = Router();

const coachSchema = z.object({
  reportId: z.string().uuid("A valid report id is required."),
});

router.get("/status", async (_req, res, next) => {
  try {
    const [chunkCount, runCount, latestEval] = await Promise.all([
      pool.query("SELECT COUNT(*)::int AS count FROM ai_chunks"),
      pool.query("SELECT COUNT(*)::int AS count FROM ai_runs WHERE status = 'completed'"),
      pool.query(
        "SELECT dataset, metrics, created_at FROM ai_eval_runs ORDER BY created_at DESC LIMIT 1"
      ),
    ]);
    res.json({
      mode: AI_MODE,
      llmEnabled,
      chatModel: llmEnabled ? CHAT_MODEL : null,
      embedding: embeddingInfo(),
      voice: {
        tts: sarvamEnabled ? "sarvam" : "browser",
        ttsModel: sarvamEnabled ? SARVAM_TTS_MODEL : null,
        speaker: sarvamEnabled ? SARVAM_TTS_SPEAKER : null,
        stt: sarvamEnabled ? "sarvam" : "browser",
        sttModel: sarvamEnabled ? SARVAM_STT_MODEL : null,
      },
      rubricVersion: "parikshak-teaching-rubric-v1",
      chunks: chunkCount.rows[0].count,
      completedRuns: runCount.rows[0].count,
      latestEval: latestEval.rows[0] || null,
    });
  } catch (error) {
    next(error);
  }
});

router.post("/coach", requireAuth, async (req, res, next) => {
  try {
    const parsed = coachSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid request." });
    }

    const result = await pool.query(
      `SELECT r.*, t.name AS teacher_name
       FROM reports r
       LEFT JOIN teachers t ON t.id = r.teacher_id
       WHERE r.id = $1`,
      [parsed.data.reportId]
    );
    const report = result.rows[0];
    if (!report) {
      return res.status(404).json({ error: "Report not found." });
    }
    if (!report.transcript) {
      return res.status(400).json({
        error: "This report does not have a stored transcript, so grounded coaching cannot run.",
      });
    }

    const duration =
      Number(report.video_metrics?.raw_duration) ||
      Number(report.audio_analysis?.duration) ||
      0;
    const events = report.video_metrics?.events || [];
    const audioTimeline = report.audio_analysis?.timeline || [];

    const coach = await runCoachAgent({
      reportId: report.id,
      teacherId: report.teacher_id,
      subject: report.subject,
      transcript: report.transcript,
      duration,
      events,
      audioTimeline,
    });

    return res.json({
      runId: coach.runId,
      coach: coach.result,
      trace: coach.trace,
    });
  } catch (error) {
    return next(error);
  }
});

const voiceSchema = z.object({
  focus: z.string().trim().min(2).max(200),
  prompt: z.string().trim().min(2).max(1200),
  response: z.string().trim().min(4).max(3000),
});

router.post("/voice-feedback", async (req, res, next) => {
  try {
    const parsed = voiceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid request." });
    }
    if (!llmEnabled) {
      return res.status(503).json({
        error: "Gemini is not configured; use the local voice rubric.",
        mode: "rule-based",
      });
    }
    const feedback = await voiceFeedbackWithLLM(parsed.data);
    return res.json(feedback);
  } catch (error) {
    return next(error);
  }
});

const speakSchema = z.object({
  text: z.string().trim().min(1).max(1200),
  languageCode: z.string().trim().min(2).max(12).optional(),
});

router.post("/voice/speak", async (req, res, next) => {
  try {
    const parsed = speakSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid request." });
    }
    if (!sarvamEnabled) {
      return res.status(503).json({
        error: "Sarvam is not configured; use browser speech.",
        mode: "browser",
      });
    }
    const audio = await synthesizeSpeech({
      text: parsed.data.text,
      languageCode: parsed.data.languageCode || "en-IN",
    });
    return res.json(audio);
  } catch (error) {
    return next(error);
  }
});

const transcribeSchema = z.object({
  audio: z.string().min(20).max(3_500_000),
  mimeType: z.string().trim().max(80).optional(),
});

router.post("/voice/transcribe", async (req, res, next) => {
  try {
    const parsed = transcribeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid request." });
    }
    if (!sarvamEnabled) {
      return res.status(503).json({
        error: "Sarvam is not configured; use browser speech recognition.",
        mode: "browser",
      });
    }
    const result = await transcribeSpeech({
      audio: parsed.data.audio,
      mimeType: parsed.data.mimeType || "audio/webm",
    });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.get("/workspace/:reportId", requireAuth, async (req, res, next) => {
  try {
    const reportResult = await pool.query(
      `SELECT r.id, r.teacher_id, r.subject, r.ai_coach, r.created_at, t.name AS teacher_name
       FROM reports r
       LEFT JOIN teachers t ON t.id = r.teacher_id
       WHERE r.id = $1`,
      [req.params.reportId]
    );
    const report = reportResult.rows[0];
    if (!report) return res.status(404).json({ error: "Report not found." });

    const [chunksResult, previousResult, goalsResult] = await Promise.all([
      pool.query(
        `SELECT id, source_type, content, start_sec, end_sec, speaker, metadata
         FROM ai_chunks
         WHERE report_id = $1 AND source_type IN ('transcript', 'event')
         ORDER BY COALESCE(start_sec, 1000000), chunk_index
         LIMIT 300`,
        [report.id]
      ),
      pool.query(
        `SELECT id, subject, created_at, overall_rating, ai_coach
         FROM reports
         WHERE teacher_id = $1 AND id <> $2 AND ai_coach IS NOT NULL
         ORDER BY created_at DESC
         LIMIT 1`,
        [report.teacher_id, report.id]
      ),
      pool.query(
        `SELECT id, report_id, dimension, label, action, baseline_score, target_score, status,
                created_at, due_date
         FROM coaching_goals
         WHERE teacher_id = $1 AND status = 'active'
         ORDER BY created_at DESC
         LIMIT 5`,
        [report.teacher_id]
      ),
    ]);

    res.json({
      report: {
        id: report.id,
        teacherId: report.teacher_id,
        teacherName: report.teacher_name,
        subject: report.subject,
        createdAt: report.created_at,
      },
      chunks: chunksResult.rows.map((row) => ({
        id: row.id,
        sourceType: row.source_type,
        content: row.content,
        startSec: row.start_sec === null ? null : Number(row.start_sec),
        endSec: row.end_sec === null ? null : Number(row.end_sec),
        speaker: row.speaker,
        metadata: row.metadata || {},
      })),
      previous: previousResult.rows[0]
        ? {
            id: previousResult.rows[0].id,
            subject: previousResult.rows[0].subject,
            createdAt: previousResult.rows[0].created_at,
            overallRating: Number(previousResult.rows[0].overall_rating) || 0,
            coach: previousResult.rows[0].ai_coach,
          }
        : null,
      goals: goalsResult.rows.map((row) => ({
        id: row.id,
        reportId: row.report_id,
        dimension: row.dimension,
        label: row.label,
        action: row.action,
        baselineScore: row.baseline_score === null ? null : Number(row.baseline_score),
        targetScore: Number(row.target_score),
        status: row.status,
        createdAt: row.created_at,
        dueDate: row.due_date,
      })),
    });
  } catch (error) {
    next(error);
  }
});

router.get("/runs/:runId", requireAuth, async (req, res, next) => {
  try {
    const trace = await getRunTrace(req.params.runId);
    if (!trace) return res.status(404).json({ error: "Run not found." });
    return res.json(trace);
  } catch (error) {
    return next(error);
  }
});

router.get("/eval/latest", requireAuth, async (_req, res, next) => {
  try {
    const result = await pool.query(
      "SELECT dataset, metrics, created_at FROM ai_eval_runs ORDER BY created_at DESC LIMIT 1"
    );
    res.json({ evaluation: result.rows[0] || null });
  } catch (error) {
    next(error);
  }
});

export default router;
