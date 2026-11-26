import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initDb, pool } from "../src/db.js";
import { RUBRIC_DIMENSIONS } from "../src/ai/rubric.js";
import { embeddingInfo } from "../src/ai/embeddings.js";
import { hybridSearch, indexReportChunks } from "../src/ai/retrieval.js";
import { assessWithFallback } from "../src/ai/llm.js";
import { buildConfidence, verifyAssessment } from "../src/ai/verifier.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const datasetPath = path.join(__dirname, "..", "eval", "rag-eval.json");
const dataset = JSON.parse(await fs.readFile(datasetPath, "utf8"));
const EVAL_TEACHER = "RAG Eval Harness";

const average = (values) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
const round = (value, digits = 4) => Number(Number(value).toFixed(digits));

async function cleanup() {
  await pool.query("DELETE FROM teachers WHERE name = $1", [EVAL_TEACHER]);
}

async function run() {
  await initDb();
  await cleanup();

  const teacher = await pool.query(
    `INSERT INTO teachers (name, subject, topics, rating, rating_count, authenticity, bias)
     VALUES ($1, 'Evaluation', ARRAY['Evaluation'], 0, 0, 100, 0) RETURNING id`,
    [EVAL_TEACHER]
  );
  const teacherId = teacher.rows[0].id;

  const perCase = [];
  const recallHits = [];
  const reciprocalRanks = [];
  const coverages = [];
  const precisions = [];
  const confidences = [];
  const retrievalTimes = [];
  const insufficientRates = [];

  try {
    for (const testCase of dataset.cases) {
      const report = await pool.query(
        `INSERT INTO reports (teacher_id, type, subject, overall_rating, transcript, video_metrics, analyzed_by, user_role, demo)
         VALUES ($1, 'video', $2, 3, $3, $4::jsonb, 'RAG Eval Harness', 'student', true)
         RETURNING id`,
        [
          teacherId,
          testCase.subject,
          testCase.transcript,
          JSON.stringify({ raw_duration: testCase.duration, events: [] }),
        ]
      );
      const reportId = report.rows[0].id;

      await indexReportChunks({
        reportId,
        teacherId,
        transcript: testCase.transcript,
        duration: testCase.duration,
        events: [],
        audioTimeline: [],
      });

      const caseEvidence = [];
      const dimensionResults = [];

      for (const dimension of RUBRIC_DIMENSIONS) {
        const query = `${dimension.label} ${dimension.queries.join(" ")} ${dimension.keywords.join(" ")}`;
        const started = Date.now();
        const results = await hybridSearch({
          query,
          reportId,
          limit: 5,
        });
        retrievalTimes.push(Date.now() - started);

        const expected = testCase.expected?.[dimension.id] || [];
        let rank = -1;
        if (expected.length) {
          rank = results.findIndex((item) =>
            expected.some((keyword) =>
              String(item.content).toLowerCase().includes(String(keyword).toLowerCase())
            )
          );
          recallHits.push(rank >= 0 ? 1 : 0);
          reciprocalRanks.push(rank >= 0 ? 1 / (rank + 1) : 0);
        }

        results.forEach((item) => {
          if (!caseEvidence.some((existing) => existing.id === item.id)) {
            caseEvidence.push(item);
          }
        });

        dimensionResults.push({
          id: dimension.id,
          expected,
          retrieved: results.length,
          hit: rank >= 0,
          rank: rank >= 0 ? rank + 1 : null,
          topScore: results[0]?.relevance ?? 0,
        });
      }

      const assessment = await assessWithFallback({
        subject: testCase.subject,
        evidence: caseEvidence,
        transcript: testCase.transcript,
        transcriptExcerpt: testCase.transcript,
        audioTimeline: [],
        useLLM: false,
      });
      const verification = verifyAssessment({
        assessment,
        evidence: caseEvidence,
        retryCount: 1,
      });
      const confidence = buildConfidence({
        dimensions: verification.dimensions,
        coverage: verification.coverage,
        citationPrecision: verification.citationPrecision,
        mode: "rule-based",
      });

      coverages.push(verification.coverage);
      precisions.push(verification.citationPrecision);
      confidences.push(confidence);
      const scoredDimensions = verification.dimensions.filter(
        (dimension) => dimension.score !== null
      );
      insufficientRates.push(
        verification.dimensions.length
          ? (verification.dimensions.length - scoredDimensions.length) /
              verification.dimensions.length
          : 0
      );

      perCase.push({
        id: testCase.id,
        subject: testCase.subject,
        dimensions: dimensionResults,
        coverage: verification.coverage,
        citationPrecision: verification.citationPrecision,
        confidence,
        evidence: caseEvidence.length,
      });
    }

    const metrics = {
      dataset: dataset.version,
      cases: dataset.cases.length,
      queries: recallHits.length,
      recallAt5: round(average(recallHits)),
      mrr: round(average(reciprocalRanks)),
      avgCoverage: round(average(coverages)),
      avgCitationPrecision: round(average(precisions)),
      avgConfidence: round(average(confidences)),
      avgInsufficientRate: round(average(insufficientRates)),
      avgRetrievalMs: round(average(retrievalTimes), 2),
      embedding: embeddingInfo(),
      perCase,
      generatedAt: new Date().toISOString(),
    };

    await pool.query(
      "INSERT INTO ai_eval_runs (dataset, metrics) VALUES ($1, $2)",
      [dataset.version, JSON.stringify(metrics)]
    );

    console.log(JSON.stringify(metrics, null, 2));
  } finally {
    await cleanup();
    await pool.end();
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
