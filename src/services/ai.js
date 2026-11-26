const RAW_KEY = (import.meta.env.VITE_EXTERNAL_API_KEY || "").trim();
const RAW_MODEL = (import.meta.env.VITE_GEMINI_MODEL || "gemini-3.1-flash-lite").trim();

export const aiEnabled = Boolean(RAW_KEY);
export const aiModel = RAW_MODEL;

const MODEL_CANDIDATES = [
  ...new Set([
    RAW_MODEL,
    "gemini-3.1-flash-lite",
    "gemini-3.6-flash",
    "gemini-flash-latest",
  ]),
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || 0));
const round = (value) => Math.round(Number(value) || 0);

const demoDelay = (ms = 900) => new Promise((resolve) => setTimeout(resolve, ms));

export const fileToGenerativePart = async (file) => {
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  return { inlineData: { data, mimeType: file.type || "application/octet-stream" } };
};

const stripFences = (text = "") =>
  String(text)
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

const extractJson = (text) => {
  const cleaned = stripFences(text);
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("AI response was not valid JSON.");
  }
};

const requestModel = async (model, parts, { temperature = 0.1, json = true } = {}) => {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${RAW_KEY}`,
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
    let detail = `HTTP ${response.status}`;
    try {
      const body = await response.json();
      detail = body?.error?.message || detail;
    } catch {
      /* ignore parse failure */
    }
    throw new Error(detail);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((part) => part.text).join("") || "";
  if (!text) throw new Error("AI returned an empty response.");
  return json ? extractJson(text) : text;
};

export const requestGeminiJson = async (partsOrPrompt, options) => {
  if (!aiEnabled) throw new Error("AI is not configured.");
  const parts = typeof partsOrPrompt === "string" ? [{ text: partsOrPrompt }] : partsOrPrompt;
  let lastError = null;

  for (const model of MODEL_CANDIDATES) {
    try {
      return await requestModel(model, parts, options);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error("AI request failed.");
};

const buildDemoTranscript = (subject) => {
  const topic = subject?.trim() || "today's topic";
  return [
    `Good morning everyone. In this session we will build a clear understanding of ${topic}.`,
    "Let us begin with the core idea and connect it to an example you already know from everyday life.",
    "Notice how the first step defines the problem, the second step identifies the rule we need, and the third step applies it carefully.",
    "Now look at the worked example on the board. I will solve the first part, and then you will predict the next step with me.",
    "A common mistake is skipping the intermediate reasoning, so let us slow down and write each assumption explicitly.",
    "If this part is clear, try the practice problem on your own for two minutes before we discuss the solution together.",
    "Remember, the goal is not only to get the answer, but to explain why each step is valid.",
  ].join(" ");
};

export const transcribeAudio = async (file, { subject } = {}) => {
  if (!aiEnabled) {
    await demoDelay(1000);
    return { text: buildDemoTranscript(subject), demo: true };
  }

  if (file.size > 18 * 1024 * 1024) {
    return {
      text: buildDemoTranscript(subject),
      demo: true,
      error: "File is too large for inline transcription. Using a demo transcript.",
    };
  }

  try {
    const audioPart = await fileToGenerativePart(file);
    const text = await requestGeminiJson(
      [
        { text: "Generate a verbatim transcription of this classroom recording. Output only the raw text, with no timestamps, labels or markdown." },
        audioPart,
      ],
      { json: false, temperature: 0.1 }
    );
    return { text: String(text).trim(), demo: false };
  } catch (error) {
    return {
      text: buildDemoTranscript(subject),
      demo: true,
      error: `Transcription failed (${error.message}). Using a demo transcript.`,
    };
  }
};

const inferTopics = (reference) => {
  if (!reference) return [];
  return String(reference)
    .split(/[\n,;]+/)
    .map((topic) => topic.replace(/^[-*\d.\s]+/, "").trim())
    .filter((topic) => topic.length > 2 && topic.length < 80)
    .slice(0, 8);
};

const buildDemoReport = ({ transcript, reference, videoMetrics, subject }) => {
  const hasVideo = Boolean(
    videoMetrics?.raw_duration || videoMetrics?.events?.length || videoMetrics?.metrics
  );
  const metrics = videoMetrics?.metrics || {};
  const focus = clamp(metrics.focusRatio ?? 0.58, 0, 1);
  const reading = clamp(metrics.readingRatio ?? 0.14, 0, 1);
  const happy = clamp(metrics.happyRatio ?? 0.18, 0, 1);
  const board = clamp(metrics.boardRatio ?? 0.22, 0, 1);
  const posture = clamp(metrics.postureRatio ?? 0.08, 0, 1);

  const engagement = round(clamp(58 + focus * 34 + happy * 24 - reading * 22, 42, 97));
  const clarity = round(clamp(68 + focus * 22 + board * 12 - reading * 16, 48, 97));
  const examples = round(clamp(64 + happy * 20 + focus * 12 - reading * 8, 45, 96));
  const doubt = round(clamp(60 + focus * 24, 42, 95));
  const simplify = round(clamp(62 + focus * 20 + board * 10 - reading * 12, 45, 96));
  const body = round(clamp(58 + focus * 28 + happy * 16 - posture * 20 - reading * 10, 40, 96));
  const overall = Number(
    clamp(2.9 + focus * 1.5 + happy * 0.7 - reading * 0.8, 2.7, 4.9).toFixed(1)
  );

  const topics = inferTopics(reference);
  const expected = topics.length ? topics : ["Core concepts", "Worked examples", "Practice problems"];
  const covered = expected.slice(0, Math.max(1, Math.ceil(expected.length * 0.8)));
  const missing = expected.slice(covered.length);
  const coverageScore = Math.round((covered.length / expected.length) * 100);

  const events = videoMetrics?.events || [];
  const subjectName = subject?.trim() || "Classroom Session";
  const transcriptSnippet = String(transcript || "").slice(0, 220);

  return {
    demo: true,
    subject: subjectName,
    overall_rating: overall,
    improvement_percentage: round(clamp(42 - overall * 6, 8, 30)),
    text_analysis: {
      semantic_parsing:
        "The lesson follows a clear explanation sequence with check-for-understanding moments. Student doubts are addressed inside the flow of the lesson.",
      syllabus_coverage: `Covered ${covered.length} of ${expected.length} reference topics in the observed session.`,
      suitable_examples:
        "Examples are connected to familiar situations, which helps students map the abstract idea to something concrete.",
      content_simplification:
        "Complex ideas are broken into smaller steps. The board work reinforces the spoken explanation.",
      doubt_resolution_quality:
        "Doubts receive direct answers with follow-up reasoning. Adding a short pause before answering could invite more student participation.",
    },
    metrics: {
      clarity_score: clarity,
      example_quality: examples,
      doubt_resolution: doubt,
      student_engagement: engagement,
      content_simplification: simplify,
      "Areas to Improve":
        reading > 0.2
          ? "Reduce reading from notes and maintain eye contact while introducing new ideas."
          : "Increase student talk time during worked examples so understanding can be checked sooner.",
      "Way to improve":
        "After each key idea, ask one quick prediction question, wait three seconds, then invite two responses before continuing.",
    },
    syllabus_coverage: {
      covered_topics: covered,
      missing_topics: missing,
      score: coverageScore,
      summary: topics.length
        ? `The session covers most of the supplied reference outline. ${missing.length ? "A short recap can close the remaining gap." : "All listed topics were addressed."}`
        : "No reference outline was supplied. Coverage is inferred from the transcript and lesson flow.",
    },
    video_analysis: hasVideo
      ? {
          body_language_score: body,
          visual_summary: `Confident delivery with ${Math.round(focus * 100)}% focused class time and ${Math.round(board * 100)}% board work. ${
            reading > 0.2
              ? "Some note reading was detected, especially during explanations."
              : "Eye contact and gestures remain purposeful through most of the session."
          }`,
          rubric_breakdown: `Engagement: ${engagement}/100 · Delivery: ${clarity}/100 · Professionalism: ${round(
            clamp(88 - posture * 18 + happy * 6, 55, 96)
          )}/100`,
        }
      : {
          body_language_score: null,
          visual_summary: "No video was supplied, so visual behaviour was not evaluated.",
          rubric_breakdown: "Not evaluated. Upload a video to include gaze, posture and board work.",
        },
    timeline_narrative: `The session opens with a recap, moves into a guided explanation of ${subjectName.toLowerCase()}, and closes with practice. ${
      events.length ? `${events.length} notable video events were detected, including board work and gaze changes.` : ""
    } ${transcriptSnippet ? `The transcript begins: "${transcriptSnippet}${transcript.length > 220 ? "…" : ""}"` : ""}`.trim(),
    transcript_excerpt: transcriptSnippet,
  };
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

  const engagement = Math.min(100, 60 + (gesturesPerMin > 8 ? 20 : 0) + (focusRatio + boardRatio > 0.8 ? 20 : 0));
  const delivery = Math.min(100, 50 + (boardRatio > 0.15 ? 25 : 0) + (focusRatio > 0.4 ? 25 : 0));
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
    events: videoMetrics?.events || [],
  };
};

export const evaluateLecture = async ({
  transcript,
  reference,
  pdfFile,
  videoMetrics,
  subject,
  teacherName,
}) => {
  const metricBlock = buildMetricsBlock(videoMetrics);
  const hasVideo = Boolean(
    videoMetrics?.raw_duration || videoMetrics?.events?.length || videoMetrics?.metrics
  );

  if (!aiEnabled) {
    await demoDelay(1200);
    return buildDemoReport({ transcript, reference, videoMetrics, subject });
  }

  const systemPrompt = `
You are "Parikshak AI", an expert pedagogical coach.
Analyse the teacher using:
1. The audio transcript (lecture content).
2. Video behavioural metrics (body language and emotion).
3. Optional reference syllabus (PDF or text).

CRITICAL RULES:
- Use only content present in the transcript. Never invent topics.
- If the transcript is about coding, do not discuss physics. Stay grounded in the supplied material.
- Be specific, constructive and practical.
- ${hasVideo
    ? "Video behavioural metrics are supplied. You may analyse gaze, posture and board work from those metrics."
    : "No video was supplied. Do NOT infer gaze, posture, body language, emotion or board work. Set body_language_score to null, visual_summary to 'No video was supplied, so visual behaviour was not evaluated.', and rubric_breakdown to 'Not evaluated.'"}

Return strictly valid JSON with this schema:
{
  "subject": "Inferred topic (1-3 words, from transcript)",
  "overall_rating": (number 1-5),
  "improvement_percentage": (integer),
  "text_analysis": {
    "semantic_parsing": "Analyse student doubts. If none, say 'No doubts raised'.",
    "syllabus_coverage": "Covered vs expected topics when a reference is supplied.",
    "suitable_examples": "Quality and relevance of examples.",
    "content_simplification": "How well complex topics were simplified.",
    "doubt_resolution_quality": "Review of answers to student doubts."
  },
  "metrics": {
    "clarity_score": (0-100),
    "example_quality": (0-100),
    "doubt_resolution": (0-100),
    "student_engagement": (0-100),
    "content_simplification": (0-100),
    "Areas to Improve": "Specific feedback",
    "Way to improve": "Actionable tips"
  },
  "syllabus_coverage": {
    "covered_topics": ["topic"],
    "missing_topics": ["topic"],
    "score": (0-100),
    "summary": "Brief comparison"
  },
  "video_analysis": {
    "body_language_score": (0-100),
    "visual_summary": "Pointwise visual report",
    "rubric_breakdown": "Engagement: ${metricBlock.engagement}/100, Delivery: ${metricBlock.delivery}/100, Professionalism: ${metricBlock.professionalism}/100"
  },
  "timeline_narrative": "Story of the class based on the timeline analysis."
}`;

  const userPrompt = `
Act as "Parikshak AI", a supportive pedagogical coach.

Teacher: ${teacherName || "Not specified"}
Subject hint: ${subject || "Not specified"}

## VISUAL METRICS
${hasVideo
    ? `- Teaching score (focus + board): ${Math.round((metricBlock.boardRatio + metricBlock.focusRatio) * 100)}%
- Happiness: ${Math.round(metricBlock.happyRatio * 100)}%
- Reading notes: ${Math.round(metricBlock.readingRatio * 100)}%
- Engagement: ${metricBlock.engagement}/100 (gestures: ${metricBlock.gesturesPerMin.toFixed(1)}/min)
- Delivery: ${metricBlock.delivery}/100
- Professionalism: ${metricBlock.professionalism}/100`
    : "No video supplied. Do not analyse visual behaviour. Use null for body_language_score."}

## TIMELINE EVENTS
${JSON.stringify(metricBlock.events.slice(0, 80))}

## TRANSCRIPT
${String(transcript || "").slice(0, 15000)}

## REFERENCE MATERIAL
${reference || (pdfFile ? "See the attached PDF." : "None")}

${hasVideo
    ? "Write the visual summary as a concise pointwise report covering executive summary, emotion, posture and multimodal board-vs-speech balance."
    : "Do not create a visual summary. Return visual_summary and rubric_breakdown as 'Not evaluated.'"}
`;

  const parts = [{ text: systemPrompt }, { text: userPrompt }];
  if (pdfFile) {
    try {
      parts.push(await fileToGenerativePart(pdfFile));
      parts.push({ text: "Use the attached PDF as the syllabus or reference material." });
    } catch {
      /* continue without PDF */
    }
  }

  try {
    const parsed = await requestGeminiJson(parts, { temperature: 0.1, json: true });
    return {
      demo: false,
      ...parsed,
      overall_rating: clamp(parsed.overall_rating ?? 3.5, 1, 5),
      improvement_percentage: clamp(parsed.improvement_percentage ?? 15, 0, 100),
    };
  } catch (error) {
    return {
      ...buildDemoReport({ transcript, reference, videoMetrics, subject }),
      demo: true,
      demoReason: `AI request failed: ${error.message}`,
    };
  }
};

const buildDemoAudioReport = ({ duration, signalMetrics, timeline }) => {
  const pace = round(signalMetrics?.estimatedPace || 120);
  const pitch = round(signalMetrics?.avgPitch || 180);
  const realDuration = Math.max(1, round(duration || 60));
  const safeDuration = Math.max(30, realDuration);
  const segments = timeline?.length
    ? timeline.slice(0, 24).map((segment) => ({
        start: round(segment.start),
        end: round(segment.end),
        speaker: segment.speaker || "Teacher",
        emotion: segment.emotion || "Engaged",
        confidence: Number(segment.confidence) || 0.6,
        content: segment.content || "Teacher-led explanation with student participation.",
      }))
    : Array.from({ length: Math.ceil(safeDuration / 60) }).slice(0, 6).map((_, index) => ({
        start: index * 60,
        end: Math.min((index + 1) * 60, safeDuration),
        speaker: "Teacher",
        emotion: index % 3 === 0 ? "Energetic" : index % 3 === 1 ? "Clear" : "Engaged",
        content: "Explains the concept, checks understanding and connects it to an example.",
      }));

  return {
    demo: true,
    timeline: segments,
    disturbances: [],
    metrics: {
      teacher_clarity: clamp(8 + (pitch > 140 ? 1 : 0), 1, 10),
      student_engagement: 8,
      interaction_quality: clamp(7 + (pace > 90 ? 1 : 0), 1, 10),
    },
    summary: `A structured classroom interaction of about ${
      realDuration < 60
        ? `${realDuration} second${realDuration === 1 ? "" : "s"}`
        : `${Math.round(realDuration / 60)} minute${Math.round(realDuration / 60) === 1 ? "" : "s"}`
    }. Voice pitch averages ${pitch} Hz with an estimated pace of ${pace} bpm.`,
    feedback:
      "Vary vocal energy deliberately when moving between explanation and questioning. Leave a short silence after each question so students have time to think and respond.",
  };
};

export const generateAudioReport = async ({ file, duration, signalMetrics, transcript, timeline }) => {
  if (!aiEnabled) {
    await demoDelay(700);
    return buildDemoAudioReport({ duration, signalMetrics, timeline });
  }

  if (!file || file.size > 18 * 1024 * 1024) {
    return buildDemoAudioReport({ duration, signalMetrics, timeline });
  }

  const prompt = `
You are an expert classroom pedagogical analyst.
Analyse this ${Math.round(duration || 0)}s extract of a classroom session.

Signal metrics:
- Average pitch: ${round(signalMetrics?.avgPitch)} Hz
- Estimated pace: ${round(signalMetrics?.estimatedPace)} bpm

Transcript excerpt:
${String(transcript || "").slice(0, 6000) || "Not available"}

Tasks:
1. Diarization: distinguish teacher and student.
2. Interaction timeline with start/end times.
3. Emotion analysis for each segment.
4. Identify disturbances or interruptions.

Return strictly this JSON:
{
  "timeline": [
    { "start": 0, "end": 15, "speaker": "Teacher", "emotion": "Energetic", "content": "Brief summary" }
  ],
  "disturbances": [
    { "start": 45, "end": 50, "type": "Loud chatter" }
  ],
  "metrics": {
    "teacher_clarity": (1-10),
    "student_engagement": (1-10),
    "interaction_quality": (1-10)
  },
  "summary": "Concise summary.",
  "feedback": "Actionable feedback for the teacher."
}`;

  try {
    const audioPart = await fileToGenerativePart(file);
    const parsed = await requestGeminiJson([{ text: prompt }, audioPart], {
      temperature: 0.1,
      json: true,
    });
    return { demo: false, ...parsed };
  } catch (error) {
    return {
      ...buildDemoAudioReport({ duration, signalMetrics, timeline }),
      demoReason: `AI request failed: ${error.message}`,
    };
  }
};

export const getQuickTip = async ({ emotion, movement, gaze }) => {
  const localTips = {
    Happy: "Your positive energy is landing well. Turn that smile into a question to keep students active.",
    Neutral: "Brighten your expression and add a short story or example to lift the room's energy.",
  };
  const fallback =
    movement === "Stationary"
      ? "Move a few steps toward the class and gesture toward the board to reset attention."
      : gaze === "Reading / Looking Down"
        ? "Lift your eyes after each sentence and make contact with three different students."
        : localTips[emotion] || "Pause, breathe, and ask one quick question to check understanding.";

  if (!aiEnabled) return fallback;

  try {
    const text = await requestGeminiJson(
      `I am a teacher. Current state: dominant emotion is ${emotion}, movement is ${movement}, gaze is ${gaze}. Give me one short sentence (max 20 words) on how to improve right now. Return plain text only.`,
      { json: false, temperature: 0.4 }
    );
    return String(text).trim().replace(/^['"]|['"]$/g, "") || fallback;
  } catch {
    return fallback;
  }
};

export const buildLocalTranscript = buildDemoTranscript;
export const buildDemoAudioAnalysis = buildDemoAudioReport;
