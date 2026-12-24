import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { CHAT_MODEL_CANDIDATES, GEMINI_API_KEY, llmEnabled } from "./config.js";
import { RUBRIC_DIMENSIONS } from "./rubric.js";

const modelInstances = new Map();

const getLangChainModel = (modelName) => {
  if (!llmEnabled) return null;
  if (!modelInstances.has(modelName)) {
    modelInstances.set(
      modelName,
      new ChatGoogleGenerativeAI({
        apiKey: GEMINI_API_KEY,
        model: modelName,
        temperature: 0.1,
        maxRetries: 1,
      })
    );
  }
  return modelInstances.get(modelName);
};

const invokeLangChainWithFallback = async (prompt) => {
  if (!llmEnabled) throw new Error("Gemini is not configured.");
  let lastError = null;
  for (const modelName of CHAT_MODEL_CANDIDATES) {
    try {
      const instance = getLangChainModel(modelName);
      const response = await instance.invoke(prompt);
      return { content: response.content, model: modelName };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("Gemini request failed.");
};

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

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || 0));
const round = (value) => Math.round(Number(value) || 0);

const formatTime = (seconds) => {
  if (seconds === null || seconds === undefined) return "time unknown";
  const safe = Math.max(0, Number(seconds));
  const minutes = Math.floor(safe / 60);
  const secs = Math.round(safe % 60);
  return `${minutes}:${secs.toString().padStart(2, "0")}`;
};

const callGeminiRest = async (parts, { temperature = 0.1, json = true } = {}) => {
  if (!llmEnabled) throw new Error("Gemini is not configured.");
  let lastError = null;

  for (const modelName of CHAT_MODEL_CANDIDATES) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          modelName
        )}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: json
              ? { responseMimeType: "application/json", temperature }
              : { temperature },
          }),
        }
      );

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error?.message || `Gemini HTTP ${response.status}`);
      }

      const data = await response.json();
      const text =
        data?.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("") || "";
      if (!text) throw new Error("Gemini returned an empty response.");
      return { data: json ? parseJson(text) : text, model: modelName };
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error("Gemini request failed.");
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const uploadToGeminiFiles = async ({ buffer, mimeType, displayName = "classroom-media" }) => {
  const startRes = await fetch(
    `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${encodeURIComponent(
      GEMINI_API_KEY
    )}`,
    {
      method: "POST",
      headers: {
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": String(buffer.length),
        "X-Goog-Upload-Header-Content-Type": mimeType,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ file: { display_name: displayName } }),
    }
  );
  if (!startRes.ok) {
    const err = await startRes.text().catch(() => "");
    throw new Error(`Gemini file upload init failed (${startRes.status}): ${err.slice(0, 160)}`);
  }
  const uploadUrl = startRes.headers.get("x-goog-upload-url");
  if (!uploadUrl) throw new Error("Gemini file upload URL was missing.");

  const uploadRes = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      "Content-Length": String(buffer.length),
      "X-Goog-Upload-Offset": "0",
      "X-Goog-Upload-Command": "upload, finalize",
    },
    body: buffer,
  });
  const uploadJson = await uploadRes.json().catch(() => null);
  if (!uploadRes.ok || !uploadJson?.file?.uri) {
    throw new Error(
      uploadJson?.error?.message || `Gemini file upload failed (${uploadRes.status}).`
    );
  }

  let fileMeta = uploadJson.file;
  const fileName = fileMeta.name;
  for (let attempt = 0; attempt < 25 && fileMeta.state === "PROCESSING"; attempt += 1) {
    await sleep(1500);
    const poll = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/${fileName}?key=${encodeURIComponent(
        GEMINI_API_KEY
      )}`
    );
    const polled = await poll.json().catch(() => null);
    if (polled?.state) fileMeta = polled;
  }
  if (fileMeta.state === "FAILED") {
    throw new Error("Gemini failed to process the uploaded media file.");
  }

  return fileMeta;
};

const deleteGeminiFile = async (fileName) => {
  if (!fileName) return;
  try {
    await fetch(
      `https://generativelanguage.googleapis.com/v1beta/${fileName}?key=${encodeURIComponent(
        GEMINI_API_KEY
      )}`,
      { method: "DELETE" }
    );
  } catch {
    /* best-effort cleanup */
  }
};

export const transcribeMediaWithGemini = async ({ buffer, mimeType, fileName }) => {
  if (!llmEnabled) throw new Error("Gemini is not configured.");
  if (!buffer?.length) throw new Error("Empty media file.");

  const cleanMime = String(mimeType || "audio/wav").split(";")[0].trim() || "audio/wav";
  const promptPart = {
    text: "Generate a faithful, verbatim transcription of this classroom recording. Output only the raw spoken text with proper punctuation, and no timestamps, speaker tags or markdown.",
  };

  if (buffer.length <= 15 * 1024 * 1024) {
    const result = await callGeminiRest(
      [
        promptPart,
        { inlineData: { data: buffer.toString("base64"), mimeType: cleanMime } },
      ],
      { json: false, temperature: 0.1 }
    );
    return {
      text: String(result.data || "").trim(),
      model: result.model,
      demo: false,
    };
  }

  let uploaded = null;
  try {
    uploaded = await uploadToGeminiFiles({
      buffer,
      mimeType: cleanMime,
      displayName: fileName || "classroom-recording",
    });
    const result = await callGeminiRest(
      [
        promptPart,
        { fileData: { mimeType: uploaded.mimeType || cleanMime, fileUri: uploaded.uri } },
      ],
      { json: false, temperature: 0.1 }
    );
    return {
      text: String(result.data || "").trim(),
      model: result.model,
      demo: false,
    };
  } finally {
    await deleteGeminiFile(uploaded?.name);
  }
};

const buildMetricsBlock = (videoMetrics) => {
  const metrics = videoMetrics?.metrics || {};
  const stats = videoMetrics?.stats || {};
  const duration = videoMetrics?.raw_duration || 1;

  const boardRatio = metrics.boardRatio ?? 0;
  const focusRatio = metrics.focusRatio ?? 0;
  const happyRatio = metrics.happyRatio ?? 0;
  const readingRatio = metrics.readingRatio ?? 0;
  const gesturesPerMin = stats.writing_count ? stats.writing_count / (duration / 60) : 0;

  const engagement = Math.min(
    100,
    60 + (gesturesPerMin > 8 ? 20 : 0) + (focusRatio + boardRatio > 0.8 ? 20 : 0)
  );
  const delivery = Math.min(
    100,
    50 + (boardRatio > 0.15 ? 25 : 0) + (focusRatio > 0.4 ? 25 : 0)
  );
  let professionalism = 80;
  if (happyRatio > 0.1) professionalism += 20;
  if ((metrics.postureRatio ?? 0) > 0.4) professionalism -= 10;
  if (readingRatio > 0.3) professionalism -= 20;
  professionalism = Math.max(0, Math.min(100, professionalism));

  return {
    boardRatio,
    focusRatio,
    happyRatio,
    readingRatio,
    gesturesPerMin,
    engagement,
    delivery,
    professionalism,
    events: Array.isArray(videoMetrics?.events) ? videoMetrics.events : [],
  };
};

export const evaluateLectureWithGemini = async ({
  transcript,
  reference,
  pdfBuffer,
  pdfMimeType,
  videoMetrics,
  subject,
  teacherName,
}) => {
  const metricBlock = buildMetricsBlock(videoMetrics);
  const hasVideo = Boolean(
    videoMetrics?.raw_duration || videoMetrics?.events?.length || videoMetrics?.metrics
  );

  const systemPrompt = `
You are "Parikshak AI", an expert pedagogical coach.
Analyse the teacher using:
1. The lecture transcript.
2. Video behavioural metrics (only when video is supplied).
3. Optional reference syllabus (PDF or text).

CRITICAL RULES:
- Use ONLY content present in the supplied transcript and reference material. Never invent topics.
- Be specific, constructive, and practical.
- ${
    hasVideo
      ? "Video behavioural metrics are supplied. Analyse gaze, posture and board work from those metrics."
      : "No video was supplied. Do NOT infer gaze, posture, body language, emotion or board work. Set body_language_score to null, visual_summary to 'No video was supplied, so visual behaviour was not evaluated.', and rubric_breakdown to 'Not evaluated.'"
  }

Return strictly valid JSON with this schema:
{
  "subject": "Inferred topic (1-4 words, from transcript)",
  "overall_rating": 4.2,
  "improvement_percentage": 15,
  "text_analysis": {
    "semantic_parsing": "Analyse student doubts. If none, say 'No doubts raised'.",
    "syllabus_coverage": "Covered vs expected topics when a reference is supplied.",
    "suitable_examples": "Quality and relevance of examples.",
    "content_simplification": "How well complex topics were simplified.",
    "doubt_resolution_quality": "Review of answers to student doubts."
  },
  "metrics": {
    "clarity_score": 85,
    "example_quality": 82,
    "doubt_resolution": 78,
    "student_engagement": 84,
    "content_simplification": 86,
    "Areas to Improve": "Specific feedback",
    "Way to improve": "Actionable tips"
  },
  "syllabus_coverage": {
    "covered_topics": ["topic"],
    "missing_topics": ["topic"],
    "score": 80,
    "summary": "Brief comparison"
  },
  "video_analysis": {
    "body_language_score": ${hasVideo ? 85 : "null"},
    "visual_summary": "Pointwise visual report",
    "rubric_breakdown": "${
      hasVideo
        ? `Engagement: ${metricBlock.engagement}/100, Delivery: ${metricBlock.delivery}/100, Professionalism: ${metricBlock.professionalism}/100`
        : "Not evaluated."
    }"
  },
  "timeline_narrative": "Story of the class based on the transcript and timeline."
}`;

  const userPrompt = `
Teacher: ${teacherName || "Not specified"}
Subject hint: ${subject || "Not specified"}

## VISUAL METRICS
${
  hasVideo
    ? `- Teaching score (focus + board): ${Math.round(
        (metricBlock.boardRatio + metricBlock.focusRatio) * 100
      )}%
- Positive expression: ${Math.round(metricBlock.happyRatio * 100)}%
- Reading notes: ${Math.round(metricBlock.readingRatio * 100)}%
- Engagement: ${metricBlock.engagement}/100 (gestures: ${metricBlock.gesturesPerMin.toFixed(1)}/min)
- Delivery: ${metricBlock.delivery}/100
- Professionalism: ${metricBlock.professionalism}/100`
    : "No video supplied. Use null for body_language_score."
}

## TIMELINE EVENTS
${JSON.stringify(metricBlock.events.slice(0, 80))}

## TRANSCRIPT
${String(transcript || "").slice(0, 20000)}

## REFERENCE MATERIAL
${reference || (pdfBuffer?.length ? "See the attached PDF syllabus." : "None")}
`;

  const parts = [{ text: systemPrompt }, { text: userPrompt }];
  if (pdfBuffer?.length) {
    parts.push({
      inlineData: {
        data: pdfBuffer.toString("base64"),
        mimeType: pdfMimeType || "application/pdf",
      },
    });
    parts.push({ text: "Use the attached PDF as the syllabus or reference material." });
  }

  const { data: parsed, model: usedModel } = await callGeminiRest(parts, {
    temperature: 0.1,
    json: true,
  });

  return {
    demo: false,
    model: usedModel,
    ...parsed,
    subject: String(parsed?.subject || subject || "Classroom session").slice(0, 140),
    overall_rating: Number(clamp(parsed?.overall_rating ?? 3.5, 1, 5).toFixed(1)),
    improvement_percentage: round(clamp(parsed?.improvement_percentage ?? 15, 0, 100)),
    video_analysis: hasVideo
      ? parsed?.video_analysis || {}
      : {
          body_language_score: null,
          visual_summary: "No video was supplied, so visual behaviour was not evaluated.",
          rubric_breakdown: "Not evaluated.",
        },
  };
};

export const generateAudioReportWithGemini = async ({
  buffer,
  mimeType,
  duration,
  signalMetrics,
  transcript,
  timeline,
}) => {
  const prompt = `
You are an expert classroom pedagogical analyst.
Analyse this ${Math.round(duration || 0)}s classroom audio session.

Signal metrics:
- Average pitch: ${round(signalMetrics?.avgPitch)} Hz
- Estimated pace: ${round(signalMetrics?.estimatedPace)} bpm
- Speech ratio: ${signalMetrics?.speechRatio ? `${Math.round(signalMetrics.speechRatio * 100)}%` : "unknown"}
- Pauses detected: ${signalMetrics?.pauses ?? "unknown"}

Transcript excerpt:
${String(transcript || "").slice(0, 8000) || "Not available"}

Acoustic timeline hints:
${Array.isArray(timeline) ? JSON.stringify(timeline.slice(0, 20)) : "None"}

Tasks:
1. Diarization: distinguish Teacher vs Student segments where possible.
2. Interaction timeline with start/end times in seconds.
3. Delivery tone label for each segment (e.g., Clear, Energetic, Engaged, Calm, Steady).
4. Identify disturbances or interruptions if present.

Return strictly this JSON:
{
  "timeline": [
    { "start": 0, "end": 15, "speaker": "Teacher", "emotion": "Energetic", "content": "Brief summary" }
  ],
  "disturbances": [
    { "start": 45, "end": 50, "type": "Loud chatter" }
  ],
  "metrics": {
    "teacher_clarity": 8,
    "student_engagement": 7,
    "interaction_quality": 8
  },
  "summary": "Concise summary.",
  "feedback": "Actionable feedback for the teacher."
}`;

  const parts = [{ text: prompt }];
  const cleanMime = String(mimeType || "audio/wav").split(";")[0].trim() || "audio/wav";
  if (buffer?.length && buffer.length <= 15 * 1024 * 1024) {
    parts.push({ inlineData: { data: buffer.toString("base64"), mimeType: cleanMime } });
  }

  const { data: parsed, model: usedModel } = await callGeminiRest(parts, {
    temperature: 0.1,
    json: true,
  });

  return {
    demo: false,
    model: usedModel,
    ...parsed,
    timeline: Array.isArray(parsed?.timeline) ? parsed.timeline : [],
    disturbances: Array.isArray(parsed?.disturbances) ? parsed.disturbances : [],
  };
};

export const generateQuickTipWithGemini = async ({ emotion, movement, gaze }) => {
  const { data } = await callGeminiRest(
    [
      {
        text: `You are a supportive live teaching practice coach. Current cues: expression=${emotion}, movement=${movement}, gaze=${gaze}. Give ONE short, practical coaching nudge (max 20 words). Plain text only, no quotes.`,
      },
    ],
    { json: false, temperature: 0.4 }
  );
  return String(data || "")
    .trim()
    .replace(/^['"]|['"]$/g, "");
};

export const evaluateFeynmanWithGemini = async ({ concept, explanation }) => {
  const { data: parsed, model: usedModel } = await callGeminiRest(
    [
      {
        text: `You are a Feynman-technique teaching coach.
Concept/lesson topic: ${concept || "Classroom topic"}
Teacher's plain-language explanation for a 12-year-old:
"""
${String(explanation || "").slice(0, 3000)}
"""

Evaluate clarity, jargon, analogy/example use, and logical flow.
Return STRICT JSON:
{
  "score": 82,
  "feedback": ["2-3 specific, concrete suggestions to simplify further"],
  "questions": ["3 Socratic follow-up questions a curious 12-year-old would ask"],
  "jargon": ["any overly complex terms that should be unpacked"]
}`,
      },
    ],
    { json: true, temperature: 0.25 }
  );

  return {
    mode: "gemini",
    model: usedModel,
    score: round(clamp(parsed?.score ?? 75, 20, 100)),
    feedback: Array.isArray(parsed?.feedback) ? parsed.feedback.slice(0, 4).map(String) : [],
    questions: Array.isArray(parsed?.questions) ? parsed.questions.slice(0, 3).map(String) : [],
    longWords: Array.isArray(parsed?.jargon) ? parsed.jargon.slice(0, 6).map(String) : [],
  };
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
2. Every dimension must cite at least one evidence ID that directly supports its explanation.
3. If evidence is insufficient for a dimension, set "score": null, "insufficient": true, and explain what evidence is missing.
4. Do not reward or penalise based on the teacher's identity, subject, gender or writing style.
5. Coaching actions must be specific and grounded in the cited evidence.
6. In each dimension's "explanation", reference concrete words or actions from the cited evidence.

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
  const response = await invokeLangChainWithFallback(
    makePrompt({ subject, evidence, transcriptExcerpt })
  );
  const parsed = parseJson(asText(response.content));
  if (!Array.isArray(parsed.dimensions)) throw new Error("LLM response missing dimensions.");
  return { ...parsed, model: response.model };
};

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
  return [];
};

const questionsConfidence = (questionMarks, evidenceCount) =>
  Number(
    clamp(0.35 + Math.min(0.2, questionMarks * 0.02) + evidenceCount * 0.02, 0.35, 0.7).toFixed(2)
  );

const buildRuleAssessment = ({ subject, evidence, transcript, audioTimeline }) => {
  const transcriptText = String(transcript || "").toLowerCase();
  const evidenceText = evidence.map((item) => item.content).join(" ").toLowerCase();
  const text = `${transcriptText} ${evidenceText}`;
  const questionMarks = (text.match(/\?/g) || []).length;
  const openMarkers = keywordScore(text, ["why", "how", "explain", "what if", "predict", "compare"]);
  const positiveMarkers = keywordScore(text, [
    "good",
    "great",
    "exactly",
    "thank",
    "try",
    "build",
    "idea",
    "improve",
  ]);
  const clarityMarkers = keywordScore(text, [
    "example",
    "because",
    "step",
    "first",
    "next",
    "remember",
    "practice",
  ]);
  const pacingMarkers = keywordScore(text, [
    "next",
    "then",
    "now",
    "move",
    "practice",
    "minute",
    "transition",
    "summary",
  ]);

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
        return {
          score: null,
          confidence: 0.2,
          insufficient: true,
          explanation:
            "No explicit wait-time evidence was found. Record a timestamped transcript or audio pauses to score this dimension.",
        };
      }
      return {
        score: 3,
        confidence: 0.45,
        insufficient: false,
        explanation:
          "Wait or pause cues appear in the evidence; confirm the actual pause length before raising the score.",
      };
    })(),
    question_quality: {
      score: clamp(
        2 + Math.min(2, Math.floor(openMarkers / 2)) + (questionMarks >= 4 ? 1 : 0),
        1,
        5
      ),
      confidence: questionsConfidence(questionMarks, evidence.length),
      insufficient: questionMarks === 0,
      explanation: `${questionMarks} question marks and ${openMarkers} open-ended reasoning markers were found in the retrieved evidence.`,
    },
    student_talk: {
      score:
        studentRatio === null
          ? clamp(
              2 + (keywordScore(text, ["student", "pair", "discuss", "share"]) > 0 ? 1 : 0),
              1,
              5
            )
          : clamp(1 + Math.round(studentRatio * 8), 1, 5),
      confidence: studentRatio === null ? 0.35 : 0.55,
      insufficient: false,
      explanation:
        studentRatio === null
          ? "No speaker-labelled audio timeline was available; score uses discussion cues only."
          : `Approximately ${Math.round(
              studentRatio * 100
            )}% of speaker-labelled audio time belongs to students.`,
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
      insufficient: result.insufficient || evidenceItems.length === 0,
      weak_evidence: evidenceItems.length < 2,
    };
  });

  const ranked = dimensions
    .filter((dimension) => dimension.score !== null && !dimension.insufficient)
    .sort((left, right) => left.score - right.score)
    .slice(0, 3);

  const coaching = ranked.map((dimension, index) => {
    const rubric = RUBRIC_DIMENSIONS.find((item) => item.id === dimension.id);
    return {
      priority: index + 1,
      dimension: dimension.id,
      action:
        rubric?.coachingMoves[index % (rubric?.coachingMoves.length || 1)] ||
        "Plan one specific change for the next lesson.",
      research_basis: rubric?.researchBasis || "Grounded in classroom observation research.",
      evidence_ids: dimension.evidence_ids,
    };
  });

  const scored = dimensions.filter((dimension) => dimension.score !== null && !dimension.insufficient);
  const average = scored.length
    ? scored.reduce((sum, dimension) => sum + dimension.score, 0) / scored.length
    : null;

  return {
    mode: "rule-based",
    summary: average
      ? `Rule-based baseline for ${subject || "the lesson"} scored ${scored.length} of ${
          dimensions.length
        } dimensions. ${
          dimensions.filter((dimension) => dimension.insufficient).length
        } dimension(s) had insufficient evidence.`
      : `The retrieval set for ${
          subject || "the lesson"
        } did not contain enough evidence to score the rubric.`,
    dimensions,
    coaching,
    overallScore: average ? Number(average.toFixed(2)) : null,
    insufficientDimensions: dimensions
      .filter((dimension) => dimension.insufficient)
      .map((dimension) => dimension.id),
  };
};

export const voiceFeedbackWithLLM = async ({ focus, prompt, response }) => {
  const result = await invokeLangChainWithFallback(`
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
    score: round(clamp(Number(parsed.score), 0, 100)),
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
  if (useLLM && llmEnabled) {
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
