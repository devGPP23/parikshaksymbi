import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { pool } from "../db.js";
import { CHAT_MODEL, RUBRIC_VERSION, llmEnabled } from "./config.js";
import { RUBRIC_DIMENSIONS } from "./rubric.js";
import { hybridSearch, indexReportChunks, retrievalStats } from "./retrieval.js";
import { embedDocuments } from "./embeddings.js";
import { assessWithFallback } from "./llm.js";
import { buildConfidence, verifyAssessment } from "./verifier.js";

const CoachState = Annotation.Root({
  reportId: Annotation,
  teacherId: Annotation,
  subject: Annotation,
  transcript: Annotation,
  duration: Annotation,
  events: Annotation,
  audioTimeline: Annotation,
  dimensions: Annotation,
  evidence: Annotation,
  evidenceByDimension: Annotation,
  assessment: Annotation,
  verification: Annotation,
  coaching: Annotation,
  confidence: Annotation,
  overallScore: Annotation,
  retryCount: Annotation,
  retrievalStats: Annotation,
  result: Annotation,
  steps: Annotation({
    reducer: (left, right) => [...(left || []), ...(right || [])],
    default: () => [],
  }),
});

const sanitizeForTrace = (value, depth = 0) => {
  if (depth > 4) return "[depth]";
  if (typeof value === "string") return value.length > 900 ? `${value.slice(0, 900)}…` : value;
  if (Array.isArray(value)) return value.slice(0, 12).map((item) => sanitizeForTrace(item, depth + 1));
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, item] of Object.entries(value).slice(0, 20)) {
      out[key] = sanitizeForTrace(item, depth + 1);
    }
    return out;
  }
  return value;
};

const createRun = async ({ teacherId, reportId, mode, model }) => {
  const result = await pool.query(
    `INSERT INTO ai_runs (teacher_id, report_id, mode, model)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [teacherId, reportId, mode, model]
  );
  return result.rows[0].id;
};

const saveStep = async ({ runId, node, status, durationMs, input, output, error }) => {
  await pool.query(
    `INSERT INTO ai_run_steps (run_id, node, status, duration_ms, input, output, error)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      runId,
      node,
      status,
      Math.round(durationMs),
      JSON.stringify(sanitizeForTrace(input)),
      JSON.stringify(sanitizeForTrace(output)),
      error || null,
    ]
  );
};

const finishRun = async ({ runId, status, stats, error }) => {
  await pool.query(
    `UPDATE ai_runs
     SET status = $1, stats = $2, error = $3, completed_at = now()
     WHERE id = $4`,
    [status, JSON.stringify(stats || {}), error || null, runId]
  );
};

const persistEvidence = async ({ runId, dimensions }) => {
  const rows = [];
  for (const dimension of dimensions) {
    for (const citation of dimension.evidence || []) {
      rows.push([
        runId,
        dimension.id,
        citation.chunkId,
        citation.quote,
        citation.startSec ?? null,
        citation.endSec ?? null,
        citation.sourceType || null,
        citation.relevance ?? null,
        Boolean(citation.supported),
      ]);
    }
  }
  if (!rows.length) return;
  const values = [];
  const placeholders = rows.map((row, index) => {
    const base = index * 9;
    values.push(...row);
    return `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9})`;
  });
  await pool.query(
    `INSERT INTO ai_evidence (
       run_id, dimension, chunk_id, quote, start_sec, end_sec, source_type, relevance, supported
     ) VALUES ${placeholders.join(",")}`,
    values
  );
};

const expandQuery = (dimension) =>
  [dimension.label, ...(dimension.queries || []), ...(dimension.keywords || [])].join(" ");

const stepWrapper = (runId, name, fn) => async (state) => {
  const started = Date.now();
  try {
    const output = await fn(state);
    const durationMs = Date.now() - started;
    await saveStep({ runId, node: name, status: "success", durationMs, input: state, output });
    return {
      ...output,
      steps: [{ node: name, status: "success", durationMs }],
    };
  } catch (error) {
    const durationMs = Date.now() - started;
    await saveStep({
      runId,
      node: name,
      status: "error",
      durationMs,
      input: state,
      output: null,
      error: error.message,
    });
    throw error;
  }
};

const planNode = async (state) => ({
  dimensions: RUBRIC_DIMENSIONS.map((dimension) => ({
    id: dimension.id,
    label: dimension.label,
    queries: dimension.queries,
    keywords: dimension.keywords,
  })),
  retryCount: state.retryCount || 0,
});

const retrieveNode = async (state) => {
  const missing = state.verification?.missingDimensions || [];
  const targets =
    state.retryCount > 0 && missing.length
      ? state.dimensions.filter((dimension) => missing.includes(dimension.id))
      : state.dimensions;

  const existingEvidence = state.evidence || [];
  const existingByDimension = { ...(state.evidenceByDimension || {}) };
  const existingIds = new Set(existingEvidence.map((item) => item.id));
  const queryStats = [];

  const queries = targets.map((dimension) =>
    state.retryCount > 0
      ? `${expandQuery(dimension)} evidence from classroom transcript`
      : `${dimension.label}: ${dimension.queries.join(" ")}`
  );

  // Batch all dimension query embeddings in a single API roundtrip, then search Neon in parallel.
  const queryVectors = queries.length ? await embedDocuments(queries) : [];
  const searchResults = await Promise.all(
    targets.map((dimension, index) =>
      hybridSearch({
        query: queries[index],
        queryVector: queryVectors[index],
        reportId: state.reportId,
        limit: 6,
      }).then((retrieved) => ({ dimension, query: queries[index], retrieved }))
    )
  );

  for (const { dimension, query, retrieved } of searchResults) {
    queryStats.push(retrievalStats(query, retrieved));
    for (const item of retrieved) {
      if (!existingIds.has(item.id)) {
        existingIds.add(item.id);
        existingEvidence.push(item);
      }
      if (!existingByDimension[dimension.id]) existingByDimension[dimension.id] = [];
      if (!existingByDimension[dimension.id].some((entry) => entry.id === item.id)) {
        existingByDimension[dimension.id].push(item);
      }
    }
  }

  return {
    evidence: existingEvidence,
    evidenceByDimension: existingByDimension,
    retrievalStats: {
      queries: queryStats,
      uniqueChunks: existingEvidence.length,
      retry: state.retryCount || 0,
    },
  };
};

const assessNode = async (state) => {
  const assessment = await assessWithFallback({
    subject: state.subject,
    evidence: state.evidence || [],
    transcript: state.transcript,
    transcriptExcerpt: String(state.transcript || "").slice(0, 3000),
    audioTimeline: state.audioTimeline || [],
  });
  return { assessment };
};

const verifyNode = async (state) => {
  const verification = verifyAssessment({
    assessment: state.assessment,
    evidence: state.evidence || [],
    retryCount: state.retryCount || 0,
  });
  return { verification };
};

const retryNode = async (state) => ({
  retryCount: (state.retryCount || 0) + 1,
});

const coachNode = async (state) => {
  const assessment = state.assessment || {};
  const dimensions = state.verification?.dimensions || [];
  const byId = new Map(dimensions.map((dimension) => [dimension.id, dimension]));

  const actions = (assessment.coaching || [])
    .map((item, index) => {
      const dimension = byId.get(item.dimension);
      const evidenceIds = (item.evidence_ids || []).filter((id) =>
        (dimension?.evidence || []).some((citation) => citation.chunkId === id)
      );
      const fallbackIds = evidenceIds.length
        ? evidenceIds
        : (dimension?.evidence || []).map((citation) => citation.chunkId);
      return {
        priority: item.priority || index + 1,
        dimension: item.dimension,
        label: dimension?.label || item.dimension,
        action: item.action,
        research_basis: item.research_basis || "Grounded in classroom observation research.",
        evidence_ids: fallbackIds.slice(0, 3),
      };
    })
    .filter((item) => item.action);

  if (!actions.length) {
    const ranked = dimensions
      .filter((dimension) => dimension.score !== null)
      .sort((left, right) => left.score - right.score)
      .slice(0, 3);
    ranked.forEach((dimension, index) => {
      const rubric = RUBRIC_DIMENSIONS.find((item) => item.id === dimension.id);
      actions.push({
        priority: index + 1,
        dimension: dimension.id,
        label: dimension.label,
        action: rubric?.coachingMoves[0] || "Choose one concrete change for the next lesson.",
        research_basis: rubric?.researchBasis || "Grounded in classroom observation research.",
        evidence_ids: (dimension.evidence || []).map((citation) => citation.chunkId).slice(0, 3),
      });
    });
  }

  return { coaching: actions };
};

const finalizeNode = async (state) => {
  const verification = state.verification || {};
  const dimensions = verification.dimensions || [];
  const scored = dimensions.filter((dimension) => dimension.score !== null);
  const overallScore = scored.length
    ? Number(
        (
          scored.reduce((sum, dimension) => sum + (Number(dimension.score) || 0), 0) /
          scored.length
        ).toFixed(2)
      )
    : null;
  const mode = state.assessment?.mode || "rule-based";
  const confidence = buildConfidence({
    dimensions,
    coverage: verification.coverage || 0,
    citationPrecision: verification.citationPrecision || 0,
    mode,
  });

  const insufficient = dimensions
    .filter((dimension) => dimension.insufficient || dimension.score === null)
    .map((dimension) => dimension.label || dimension.id);

  const result = {
    version: "evidence-grounded-coach-v1",
    rubricVersion: RUBRIC_VERSION,
    generatedAt: new Date().toISOString(),
    mode,
    model: state.assessment?.model || (mode === "gemini" ? CHAT_MODEL : "rule-based-baseline"),
    overallScore,
    confidence,
    summary:
      state.assessment?.summary ||
      (overallScore
        ? `Evidence-grounded coach scored ${scored.length} of ${dimensions.length} dimensions.`
        : "Insufficient evidence to score the rubric."),
    dimensions: dimensions.map((dimension) => ({
      id: dimension.id,
      label: dimension.label,
      score: dimension.score,
      confidence: dimension.confidence,
      insufficient: Boolean(dimension.insufficient),
      weakEvidence: Boolean(dimension.weak_evidence) || dimension.supportedCitations === 0,
      explanation: dimension.explanation,
      evidence: dimension.evidence,
    })),
    coaching: state.coaching || [],
    grounding: {
      coverage: verification.coverage || 0,
      citationPrecision: verification.citationPrecision || 0,
      totalCitations: verification.totalCitations || 0,
      supportedCitations: verification.supportedCitations || 0,
      missingDimensions: verification.missingDimensions || [],
      insufficientDimensions: insufficient,
    },
    retrieval: state.retrievalStats || {},
    trace: state.steps || [],
    disclaimer:
      mode === "gemini"
        ? "AI-assisted coaching. Verify evidence before using it for formal evaluation."
        : "Rule-based baseline. Gemini was not configured; scores are heuristic and must be reviewed.",
  };

  return { result, confidence, overallScore };
};

const buildGraph = (runId) => {
  const graph = new StateGraph(CoachState);
  graph
    .addNode("plan", stepWrapper(runId, "plan", planNode))
    .addNode("retrieve", stepWrapper(runId, "retrieve", retrieveNode))
    .addNode("assess", stepWrapper(runId, "assess", assessNode))
    .addNode("verify", stepWrapper(runId, "verify", verifyNode))
    .addNode("retry", stepWrapper(runId, "retry", retryNode))
    .addNode("coach", stepWrapper(runId, "coach", coachNode))
    .addNode("finalize", stepWrapper(runId, "finalize", finalizeNode))
    .addEdge(START, "plan")
    .addEdge("plan", "retrieve")
    .addEdge("retrieve", "assess")
    .addEdge("assess", "verify")
    .addConditionalEdges(
      "verify",
      (state) => (state.verification?.needsRetry ? "retry" : "coach"),
      { retry: "retry", coach: "coach" }
    )
    .addEdge("retry", "retrieve")
    .addEdge("coach", "finalize")
    .addEdge("finalize", END);
  return graph.compile();
};

export const runCoachAgent = async ({
  reportId,
  teacherId,
  subject,
  transcript,
  duration,
  events,
  audioTimeline,
  mode = llmEnabled ? "gemini" : "rule-based",
  model = llmEnabled ? CHAT_MODEL : "rule-based-baseline",
}) => {
  const indexing = await indexReportChunks({
    reportId,
    teacherId,
    transcript,
    duration,
    events,
    audioTimeline,
  });
  const runId = await createRun({ teacherId, reportId, mode, model });
  const started = Date.now();
  const graph = buildGraph(runId);

  try {
    const initialState = {
      reportId,
      teacherId,
      subject,
      transcript,
      duration,
      events: events || [],
      audioTimeline: audioTimeline || [],
      dimensions: [],
      evidence: [],
      evidenceByDimension: {},
      assessment: null,
      verification: null,
      coaching: [],
      confidence: 0,
      overallScore: null,
      retryCount: 0,
      retrievalStats: { indexing },
      result: null,
      steps: [],
    };

    const finalState = await graph.invoke(initialState, { configurable: { thread_id: runId } });
    const result = finalState.result;
    result.trace = finalState.steps || result.trace || [];
    const latencyMs = Date.now() - started;

    await persistEvidence({ runId, dimensions: result.dimensions });
    await pool.query(
      `UPDATE reports
       SET ai_coach = $1, ai_confidence = $2, ai_run_id = $3
       WHERE id = $4`,
      [JSON.stringify(result), result.confidence, runId, reportId]
    );

    await finishRun({
      runId,
      status: "completed",
      stats: {
        latencyMs,
        mode: result.mode,
        model: result.model,
        confidence: result.confidence,
        overallScore: result.overallScore,
        coverage: result.grounding.coverage,
        citationPrecision: result.grounding.citationPrecision,
        evidence: result.dimensions.reduce(
          (sum, dimension) => sum + (dimension.evidence?.length || 0),
          0
        ),
        indexing,
      },
    });

    return { runId, result, trace: finalState.steps };
  } catch (error) {
    await finishRun({
      runId,
      status: "failed",
      stats: { latencyMs: Date.now() - started },
      error: error.message,
    });
    throw error;
  }
};

export const getRunTrace = async (runId) => {
  const run = await pool.query("SELECT * FROM ai_runs WHERE id = $1", [runId]);
  if (!run.rows.length) return null;
  const steps = await pool.query(
    "SELECT node, status, duration_ms, input, output, error, created_at FROM ai_run_steps WHERE run_id = $1 ORDER BY created_at",
    [runId]
  );
  const evidence = await pool.query(
    "SELECT dimension, quote, start_sec, end_sec, source_type, relevance, supported FROM ai_evidence WHERE run_id = $1 ORDER BY created_at",
    [runId]
  );
  return { run: run.rows[0], steps: steps.rows, evidence: evidence.rows };
};
