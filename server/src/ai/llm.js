import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { CHAT_MODEL, GEMINI_API_KEY, llmEnabled } from "./config.js";
import { RUBRIC_DIMENSIONS } from "./rubric.js";

const model = llmEnabled
  ? new ChatGoogleGenerativeAI({
      apiKey: GEMINI_API_KEY,
      model: CHAT_MODEL,
      temperature: 0.1,
      maxRetries: 1,
    })
  : null;

const asText = (content) => {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : part?.text || ""))
      .join("");
  }
  return String(content || "");
};

const parseJson = (text) => {
  const clean = String(text || "")
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();
  try {
    return JSON.parse(clean);
  } catch {
    const start = clean.indexOf("{");
    const end = clean.lastIndexOf("}");
    if (start !== -1 && end > start) return JSON.parse(clean.slice(start, end + 1));
    throw new Error("LLM response was not valid JSON.");
  }
};

const formatTime = (seconds) => {
  if (seconds === null || seconds === undefined) return "time unknown";
  const safe = Math.max(0, Number(seconds));
  const minutes = Math.floor(safe / 60);
  const secs = Math.round(safe % 60);
  return `${minutes}:${secs.toString().padStart(2, "0")}`;
};

const makePrompt = ({ subject, evidence, transcriptExcerpt }) => {
  const rubric = RUBRIC_DIMENSIONS.map(
    (dimension) =>
      `- ${dimension.id} (${dimension.label}): ${dimension.criteria} Coaching moves: ${dimension.coachingMoves.join(" ")}`
  ).join("\n");

  const evidenceText = evidence
    .map(
      (item) =>
        `[${item.id}] (${formatTime(item.startSec)}-${formatTime(item.endSec)}, ${item.sourceType}) ${String(item.content).slice(0, 500)}`
    )
    .join("\n");

  return `
You are "Parikshak Coach", an evidence-grounded pedagogical coach.

RULES:
1. Score ONLY from the supplied evidence. Do not use outside assumptions.
2. Every dimension must cite at least one evidence ID.
3. If evidence is insufficient for a dimension, set "score": null, "insufficient": true, and explain what evidence is missing.
4. Do not reward or penalise based on the teacher's identity, subject, gender or writing style.
5. Coaching actions must be specific and grounded in the cited evidence.

SUBJECT: ${subject || "Unknown"}
TRANSCRIPT EXCERPT: ${String(transcriptExcerpt || "").slice(0, 3000)}

RUBRIC:
${rubric}

EVIDENCE:
${evidenceText || "No evidence retrieved."}

Return STRICT JSON:
{
  "summary": "2-3 sentence evidence-grounded summary",
  "dimensions": [
    {
      "id": "wait_time",
      "score": 1,
      "confidence": 0.0,
      "evidence_ids": ["chunk-id"],
      "explanation": "what the evidence shows",
      "insufficient": false
    }
  ],
  "coaching": [
    {
      "priority": 1,
      "dimension": "wait_time",
      "action": "specific next action",
      "research_basis": "why this matters",
      "evidence_ids": ["chunk-id"]
    }
  ]
}`;
};

export const assessWithLLM = async ({ subject, evidence, transcriptExcerpt }) => {
  if (!model) throw new Error("Gemini is not configured.");
  const response = await model.invoke(makePrompt({ subject, evidence, transcriptExcerpt }));
  const parsed = parseJson(asText(response.content));
  if (!Array.isArray(parsed.dimensions)) throw new Error("LLM response missing dimensions.");
  return parsed;
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || 0));

const keywordScore = (text, keywords) =>
  keywords.reduce((count, keyword) => count + (text.includes(keyword) ? 1 : 0), 0);

const pickEvidence = (evidence, dimension, limit = 2) => {
  const scored = evidence
    .map((item) => {
      const text = String(item.content || "").toLowerCase();
      const hits = dimension.keywords.reduce(
        (count, keyword) => count + (text.includes(String(keyword).toLowerCase()) ? 1 : 0),
        0
      );
      return { item, hits };
    })
    .filter((entry) => entry.hits > 0)
    .sort((left, right) => right.hits - left.hits || right.item.relevance - left.item.relevance);

  if (scored.length) return scored.slice(0, limit).map((entry) => entry.item);
  return evidence.slice(0, limit);
};

const buildRuleAssessment = ({ subject, evidence, transcript, audioTimeline }) => {
  const transcriptText = String(transcript || "").toLowerCase();
  const evidenceText = evidence.map((item) => item.content).join(" ").toLowerCase();
  const text = `${transcriptText} ${evidenceText}`;
  const questionMarks = (text.match(/\?/g) || []).length;
  const openMarkers = keywordScore(text, ["why", "how", "explain", "what if", "predict", "compare"]);
  const positiveMarkers = keywordScore(text, ["good", "great", "exactly", "thank", "try", "build", "idea", "improve"]);
  const clarityMarkers = keywordScore(text, ["example", "because", "step", "first", "next", "remember", "practice"]);
  const pacingMarkers = keywordScore(text, ["next", "then", "now", "move", "practice", "minute", "transition", "summary"]);

  const timeline = Array.isArray(audioTimeline) ? audioTimeline : [];
  const studentSeconds = timeline
    .filter((segment) => String(segment.speaker || "").toLowerCase().includes("student"))
    .reduce((sum, segment) => sum + Math.max(0, Number(segment.end) - Number(segment.start)), 0);
  const totalSeconds = timeline.reduce(
    (sum, segment) => sum + Math.max(0, Number(segment.end) - Number(segment.start)),
    0
  );
  const studentRatio = totalSeconds ? studentSeconds / totalSeconds : null;

  const scores = {
    wait_time: (() => {
      const hasWaitEvidence = /wait|pause|silence|think time|count to/.test(text);
      if (!hasWaitEvidence) {
        return { score: null, confidence: 0.2, insufficient: true, explanation: "No explicit wait-time evidence was found. Record a timestamped transcript or audio pauses to score this dimension." };
      }
      return { score: 3, confidence: 0.45, insufficient: false, explanation: "Wait/pause language appears in the evidence; confirm the actual pause length before raising the score." };
    })(),
    question_quality: {
      score: clamp(2 + Math.min(2, Math.floor(openMarkers / 2)) + (questionMarks >= 4 ? 1 : 0), 1, 5),
      confidence: questionsConfidence(questionMarks, evidence.length),
      insufficient: questionMarks === 0,
      explanation: `${questionMarks} question marks and ${openMarkers} open-ended reasoning markers were found in the retrieved evidence.`,
    },
    student_talk: {
      score:
        studentRatio === null
          ? clamp(2 + (keywordScore(text, ["student", "pair", "discuss", "share"]) > 0 ? 1 : 0), 1, 5)
          : clamp(1 + Math.round(studentRatio * 8), 1, 5),
      confidence: studentRatio === null ? 0.35 : 0.55,
      insufficient: false,
      explanation:
        studentRatio === null
          ? "No speaker-labelled audio timeline was available; score uses discussion cues only."
          : `Approximately ${Math.round(studentRatio * 100)}% of speaker-labelled audio time belongs to students.`,
    },
    clarity: {
      score: clamp(2 + Math.min(2, Math.floor(clarityMarkers / 2)), 1, 5),
      confidence: clamp(0.3 + evidence.length * 0.04, 0.3, 0.6),
      insufficient: evidence.length === 0,
      explanation: `${clarityMarkers} clarity and example markers were found in the retrieved evidence.`,
    },
    feedback_climate: {
      score: clamp(2 + Math.min(2, Math.floor(positiveMarkers / 2)), 1, 5),
      confidence: clamp(0.3 + positiveMarkers * 0.03, 0.3, 0.6),
      insufficient: evidence.length === 0,
      explanation: `${positiveMarkers} encouraging or feedback-related markers were found in the retrieved evidence.`,
    },
    pacing: {
      score: clamp(2 + Math.min(2, Math.floor(pacingMarkers / 3)), 1, 5),
      confidence: clamp(0.3 + pacingMarkers * 0.03, 0.3, 0.6),
      insufficient: evidence.length === 0,
      explanation: `${pacingMarkers} pacing and transition markers were found in the retrieved evidence.`,
    },
  };

  const dimensions = RUBRIC_DIMENSIONS.map((dimension) => {
    const result = scores[dimension.id];
    const evidenceItems = pickEvidence(evidence, dimension);
    return {
      id: dimension.id,
      label: dimension.label,
      score: result.score,
      confidence: Number(result.confidence.toFixed(2)),
      evidence_ids: evidenceItems.map((item) => item.id),
      explanation: result.explanation,
      insufficient: result.insufficient,
      weak_evidence: evidenceItems.length < 2,
    };
  });

  const ranked = dimensions
    .filter((dimension) => dimension.score !== null)
    .sort((left, right) => left.score - right.score)
    .slice(0, 3);

  const coaching = ranked.map((dimension, index) => {
    const rubric = RUBRIC_DIMENSIONS.find((item) => item.id === dimension.id);
    return {
      priority: index + 1,
      dimension: dimension.id,
      action: rubric?.coachingMoves[index % (rubric?.coachingMoves.length || 1)] || "Plan one specific change for the next lesson.",
      research_basis: rubric?.researchBasis || "Grounded in classroom observation research.",
      evidence_ids: dimension.evidence_ids,
    };
  });

  const scored = dimensions.filter((dimension) => dimension.score !== null);
  const average = scored.length
    ? scored.reduce((sum, dimension) => sum + dimension.score, 0) / scored.length
    : null;

  return {
    mode: "rule-based",
    summary: average
      ? `Rule-based baseline for ${subject || "the lesson"} scored ${scored.length} of ${dimensions.length} dimensions. ${dimensions.filter((dimension) => dimension.insufficient).length} dimension(s) had insufficient evidence.`
      : `The retrieval set for ${subject || "the lesson"} did not contain enough evidence to score the rubric.`,
    dimensions,
    coaching,
    overallScore: average ? Number(average.toFixed(2)) : null,
    insufficientDimensions: dimensions.filter((dimension) => dimension.insufficient).map((dimension) => dimension.id),
  };
};

const questionsConfidence = (questionMarks, evidenceCount) =>
  Number(clamp(0.35 + Math.min(0.2, questionMarks * 0.02) + evidenceCount * 0.02, 0.35, 0.7).toFixed(2));

export const voiceFeedbackWithLLM = async ({ focus, prompt, response }) => {
  if (!model) throw new Error("Gemini is not configured.");
  const result = await model.invoke(`
You are a concise classroom voice coach.
Focus: ${focus}
Coach prompt: ${prompt}
Teacher response: ${response}

Judge whether the response is specific, timed, and observable for students.
Return STRICT JSON:
{"score": 0-100, "notes": ["two short, concrete coaching notes"]}
`);
  const parsed = parseJson(asText(result.content));
  const notes = Array.isArray(parsed.notes) ? parsed.notes.slice(0, 3).map(String) : [];
  if (!notes.length) throw new Error("Gemini returned no coaching notes.");
  return {
    score: Math.round(clamp(Number(parsed.score), 0, 100)),
    notes,
    mode: "gemini",
  };
};

export const assessWithFallback = async ({
  subject,
  evidence,
  transcript,
  transcriptExcerpt,
  audioTimeline,
  useLLM = true,
}) => {
  if (useLLM && model) {
    try {
      const llm = await assessWithLLM({ subject, evidence, transcriptExcerpt });
      return { ...llm, mode: "gemini" };
    } catch (error) {
      console.warn("Gemini assessment failed; using rule-based baseline:", error.message);
      return {
        ...buildRuleAssessment({ subject, evidence, transcript, audioTimeline }),
        llmError: error.message,
      };
    }
  }
  return buildRuleAssessment({ subject, evidence, transcript, audioTimeline });
};
