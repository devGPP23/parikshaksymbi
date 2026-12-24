import { coachApi, isBackendEnabled } from "../lib/api";

// All Gemini & Sarvam AI keys stay strictly server-side.
// Never bundle VITE_EXTERNAL_API_KEY into the browser build.
export const aiEnabled = false;

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || 0));
const round = (value) => Math.round(Number(value) || 0);
const demoDelay = (ms = 500) => new Promise((resolve) => setTimeout(resolve, ms));

let cachedStatus = null;
let cachedAt = 0;

export const fetchAiStatus = async ({ force = false } = {}) => {
  if (!isBackendEnabled) {
    return {
      mode: "rule-based",
      llmEnabled: false,
      chatModel: null,
      demoSeeded: true,
      voice: { tts: "browser", stt: "browser" },
    };
  }
  const now = Date.now();
  if (!force && cachedStatus && now - cachedAt < 30000) {
    return cachedStatus;
  }
  try {
    const status = await coachApi.status();
    cachedStatus = status;
    cachedAt = now;
    return status;
  } catch {
    return (
      cachedStatus || {
        mode: "rule-based",
        llmEnabled: false,
        chatModel: null,
        demoSeeded: false,
        voice: { tts: "browser", stt: "browser" },
      }
    );
  }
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
  if (!isBackendEnabled) {
    await demoDelay(600);
    return {
      text: buildDemoTranscript(subject),
      demo: true,
      error: "Running in offline demo mode. Using a sample transcript — you can paste or edit it below.",
    };
  }

  if (file.size > 44 * 1024 * 1024) {
    return {
      text: "",
      demo: true,
      error:
        "Recording exceeds the 44 MB upload cap even after compression. Paste the transcript manually or trim the clip.",
    };
  }

  try {
    const result = await coachApi.transcribeMedia(file, subject);
    return {
      text: String(result?.text || "").trim(),
      demo: Boolean(result?.demo),
      model: result?.model || null,
    };
  } catch (error) {
    if (error?.status === 401) {
      return {
        text: "",
        demo: true,
        authRequired: true,
        error: "Sign in to enable automatic Gemini transcription, or paste/edit the transcript manually.",
      };
    }
    return {
      text: "",
      demo: true,
      error: `Automatic transcription unavailable (${error.message}). You can paste or type the transcript below.`,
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
        ? `The session covers most of the supplied reference outline. ${
            missing.length ? "A short recap can close the remaining gap." : "All listed topics were addressed."
          }`
        : "No reference outline was supplied. Coverage is inferred from the transcript and lesson flow.",
    },
    video_analysis: hasVideo
      ? {
          body_language_score: body,
          visual_summary: `Confident delivery with ${Math.round(focus * 100)}% focused class time and ${Math.round(
            board * 100
          )}% board work. ${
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

export const evaluateLecture = async ({
  transcript,
  reference,
  pdfFile,
  videoMetrics,
  subject,
  teacherName,
}) => {
  if (!isBackendEnabled) {
    await demoDelay(700);
    return buildDemoReport({ transcript, reference, videoMetrics, subject });
  }

  try {
    const data = await coachApi.evaluateLecture({
      transcript,
      reference,
      pdfFile,
      videoMetrics,
      subject,
      teacherName,
    });
    return data.report;
  } catch (error) {
    return {
      ...buildDemoReport({ transcript, reference, videoMetrics, subject }),
      demo: true,
      authRequired: error?.status === 401,
      demoReason:
        error?.status === 401
          ? "Sign in to generate a real Gemini AI evaluation."
          : `AI evaluation unavailable: ${error.message}`,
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
    : Array.from({ length: Math.ceil(safeDuration / 60) })
        .slice(0, 6)
        .map((_, index) => ({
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

export const generateAudioReport = async ({
  file,
  duration,
  signalMetrics,
  transcript,
  timeline,
}) => {
  if (!isBackendEnabled) {
    await demoDelay(500);
    return buildDemoAudioReport({ duration, signalMetrics, timeline });
  }

  try {
    const uploadableFile = file && file.size <= 15 * 1024 * 1024 ? file : null;
    const data = await coachApi.audioReport({
      file: uploadableFile,
      duration,
      signalMetrics,
      transcript,
      timeline,
    });
    return data.report;
  } catch (error) {
    return {
      ...buildDemoAudioReport({ duration, signalMetrics, timeline }),
      demo: true,
      demoReason:
        error?.status === 401
          ? "Sign in to unlock Gemini audio interpretation."
          : `AI audio analysis unavailable: ${error.message}`,
    };
  }
};

export const getQuickTip = async ({ emotion, movement, gaze }) => {
  const lowerGaze = String(gaze || "").toLowerCase();
  const localTips = {
    Happy:
      "Your positive energy is landing well. Turn that smile into a question to keep students active.",
    Neutral:
      "Brighten your expression and add a short story or example to lift the room's energy.",
  };
  const fallback =
    movement === "Stationary"
      ? "Move a few steps toward the class and gesture toward the board to reset attention."
      : lowerGaze.includes("reading") || lowerGaze.includes("down")
        ? "Lift your eyes after each sentence and make contact with three different students."
        : localTips[emotion] ||
          "Pause, breathe, and ask one quick question to check understanding.";

  if (!isBackendEnabled) return fallback;

  try {
    const data = await coachApi.quickTip({ emotion, movement, gaze });
    return String(data?.tip || "").trim() || fallback;
  } catch {
    return fallback;
  }
};

export const evaluateFeynmanLocal = (text) => {
  const clean = String(text || "").trim();
  const words = clean.match(/[\p{L}\p{N}']+/gu) || [];
  const sentences = clean
    .split(/[.!?…।]+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  const averageSentence = words.length / Math.max(1, sentences.length);
  const longWords = [...new Set(words.filter((word) => word.length > 12))].slice(0, 6);
  const examples = (
    clean.match(/for example|for instance|such as|imagine|think of|like a/gi) || []
  ).length;
  const analogies = (clean.match(/similar to|think of it as|like a|imagine/gi) || []).length;
  const jargonPenalty = Math.min(16, longWords.length * 3);
  const sentencePenalty = Math.max(0, averageSentence - 16) * 1.6;
  const score = Math.round(
    Math.min(98, Math.max(35, 86 - sentencePenalty - jargonPenalty + examples * 5 + analogies * 3))
  );

  const feedback = [];
  if (averageSentence > 22) {
    feedback.push("Shorten sentences so a younger student can follow one idea at a time.");
  }
  if (longWords.length > 2) feedback.push(`Unpack jargon: ${longWords.join(", ")}.`);
  if (!examples) feedback.push("Add one concrete example or analogy.");
  if (score >= 80) {
    feedback.push("Clear enough for a first explanation. Now say it aloud in under two minutes.");
  }
  if (!feedback.length) {
    feedback.push("Good structure. Add a check-for-understanding question at the end.");
  }

  return {
    mode: "local",
    score,
    averageSentence: Number(averageSentence.toFixed(1)),
    examples,
    longWords,
    feedback,
    questions: [
      "Why does that step matter?",
      `What happens if we remove ${longWords[0] || "that step"}?`,
      "Can you give a completely different example?",
    ],
  };
};

export const evaluateFeynmanExplanation = async ({ concept, explanation }) => {
  const local = evaluateFeynmanLocal(explanation);
  if (!isBackendEnabled) return local;
  try {
    const ai = await coachApi.feynman({ concept, explanation });
    return {
      ...local,
      ...ai,
      averageSentence: local.averageSentence,
    };
  } catch {
    return local;
  }
};

export const buildLocalTranscript = buildDemoTranscript;
export const buildDemoAudioAnalysis = buildDemoAudioReport;
