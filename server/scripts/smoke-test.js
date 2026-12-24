import "dotenv/config";
import assert from "node:assert/strict";
import { verifyAssessment, supportCheck } from "../src/ai/verifier.js";
import { splitTranscript, buildEventChunks } from "../src/ai/chunking.js";
import { isUuid } from "../src/validators.js";
import { llmEnabled } from "../src/ai/config.js";
import {
  evaluateFeynmanWithGemini,
  evaluateLectureWithGemini,
  generateQuickTipWithGemini,
  voiceFeedbackWithLLM,
} from "../src/ai/llm.js";
import { sarvamEnabled, synthesizeSpeech } from "../src/ai/sarvam.js";
import { embedQuery } from "../src/ai/embeddings.js";

const run = async () => {
  console.log("=== Parikshak AI Production Verification Suite ===\n");

  // 1. UUID Validator
  assert.equal(isUuid("550e8400-e29b-41d4-a716-446655440000"), true);
  assert.equal(isUuid("not-a-uuid"), false);
  assert.equal(isUuid("12345"), false);
  console.log("[PASS] UUID parameter validator rejects invalid IDs cleanly");

  // 2. Discourse Chunking
  const sampleTranscript =
    "Good morning class. Today we learn rotational motion. Why does a door handle sit far from the hinge? I will wait three seconds for you to think. For example, pushing near the hinge takes much more force. Good reasoning, thank you! Next we will practice two problems for five minutes.";
  const chunks = splitTranscript({ text: sampleTranscript, duration: 120 });
  assert.ok(chunks.length >= 1, "Should create transcript chunks");
  assert.ok(chunks[0].startSec !== null && chunks[0].endSec !== null, "Chunks have timestamps");
  const events = buildEventChunks({
    events: [{ time: "0:30", type: "Board work", desc: "Draws hinge diagram" }],
    audioTimeline: [{ start: 0, end: 40, speaker: "Teacher", emotion: "Clear", content: "Intro" }],
  });
  assert.equal(events.length, 2, "Builds event + audio timeline chunks");
  console.log(`[PASS] Chunking produced ${chunks.length} transcript + ${events.length} event chunks`);

  // 3. Anti-Hallucination Citation Verifier (proves fake citations are REJECTED)
  assert.equal(
    supportCheck(
      "The teacher paused for five seconds after asking an open question.",
      "Please submit your assignment by Friday evening.",
      "wait_time",
      0.12
    ),
    false,
    "Unrelated chunk MUST NOT pass verification"
  );
  assert.equal(
    supportCheck(
      "The teacher waited three seconds after asking why the door handle sits far from the hinge.",
      "Why does a door handle sit far from the hinge? I will wait three seconds for you to think.",
      "wait_time",
      0.78
    ),
    true,
    "Relevant grounded chunk MUST pass verification"
  );

  const verified = verifyAssessment({
    assessment: {
      dimensions: [
        {
          id: "wait_time",
          label: "Wait time",
          score: 4,
          confidence: 0.85,
          explanation: "The teacher explicitly waits three seconds after asking why the door handle is far from the hinge.",
          evidence_ids: ["chunk-good", "chunk-fake"],
          insufficient: false,
        },
      ],
    },
    evidence: [
      {
        id: "chunk-good",
        content: "Why does a door handle sit far from the hinge? I will wait three seconds for you to think.",
        startSec: 10,
        endSec: 25,
        sourceType: "transcript",
        relevance: 0.82,
      },
      {
        id: "chunk-fake",
        content: "Remember to bring your lab notebooks tomorrow morning.",
        startSec: 90,
        endSec: 100,
        sourceType: "transcript",
        relevance: 0.09,
      },
    ],
  });
  assert.equal(verified.supportedCitations, 1, "Only 1 of 2 citations should verify");
  assert.equal(verified.citationPrecision, 0.5, "Precision should accurately be 0.50");
  console.log("[PASS] Citation verifier accurately catches hallucinated citations (precision=0.50)");

  // 4. Live Server-Side AI checks (when keys are configured)
  if (llmEnabled) {
    const vector = await embedQuery("wait time after asking a question");
    assert.equal(vector.length, 768, "Gemini embeddings return 768 dimensions");
    console.log("[PASS] Server-side Gemini embeddings (768-d)");

    const evalReport = await evaluateLectureWithGemini({
      transcript: sampleTranscript,
      reference: "Torque, Moment of inertia, Door hinge analogy",
      subject: "Rotational Motion",
      teacherName: "Dr. Ananya Sharma",
      videoMetrics: null,
    });
    assert.equal(evalReport.demo, false);
    assert.ok(evalReport.overall_rating >= 1 && evalReport.overall_rating <= 5);
    assert.equal(evalReport.video_analysis.body_language_score, null, "No video = null visual score");
    console.log(
      `[PASS] Server-side Gemini lecture evaluation (rating=${evalReport.overall_rating}/5, model=${evalReport.model})`
    );

    const tip = await generateQuickTipWithGemini({
      emotion: "Neutral",
      movement: "Stationary",
      gaze: "Reading / looking down",
    });
    assert.ok(tip.length > 8, "Quick tip returned text");
    console.log(`[PASS] Server-side Gemini live quick tip: "${tip}"`);

    const feynman = await evaluateFeynmanWithGemini({
      concept: "Torque",
      explanation:
        "Think of torque like pushing a heavy door. If you push near the handle far from the hinges, it swings easily. If you push right next to the hinges, you have to push much harder.",
    });
    assert.ok(feynman.score >= 20 && feynman.score <= 100);
    assert.ok(feynman.questions.length >= 1);
    console.log(`[PASS] Server-side Gemini Feynman check (score=${feynman.score}/100)`);

    const voiceFb = await voiceFeedbackWithLLM({
      focus: "Wait time",
      prompt: "How will you increase wait time in your next lesson?",
      response:
        "After asking why the door handle sits far from the hinge, I will count silently to four seconds before calling on two students to share their reasoning.",
    });
    assert.ok(voiceFb.score >= 0 && voiceFb.score <= 100);
    console.log(`[PASS] Server-side LangChain Gemini voice feedback (score=${voiceFb.score}/100)`);
  } else {
    console.log("[SKIP] GEMINI_API_KEY not set; skipped live Gemini checks");
  }

  if (sarvamEnabled) {
    const tts = await synthesizeSpeech({ text: "Great job pausing for students.", languageCode: "en-IN" });
    assert.ok(tts.audio && tts.audio.length > 1000, "Sarvam TTS returned base64 WAV");
    console.log(`[PASS] Server-side Sarvam TTS (${tts.model}, speaker=${tts.speaker})`);
  } else {
    console.log("[SKIP] SARVAM_API_KEY not set; skipped live Sarvam check");
  }

  console.log("\nALL PRODUCTION VERIFICATION CHECKS PASSED!");
};

run().catch((error) => {
  console.error("\nVERIFICATION FAILED:", error);
  process.exit(1);
});
