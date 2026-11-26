# Parikshak AI — Full AI/ML/Voice/Vision Working Guide

> Interview-first technical guide for an AI + Computer Vision interview.
>
> Focus: AI/ML reasoning, voice, vision, RAG, evaluation, guardrails, failure modes, and product decisions.
>
> Backend/frontend details are included only where they explain AI behaviour.

---

## 0. 60-Second Elevator Pitch

Parikshak AI is a **multimodal classroom coaching system**.

It takes a classroom recording or transcript and produces:

- transcript-based pedagogical analysis
- browser-side video behaviour signals
- local audio signal metrics
- AI-generated coaching report
- evidence-grounded rubric scores
- timestamped citations for every rubric dimension
- a weekly teaching goal
- a voice-based practice coach

Core AI stack:

- **Gemini 3.1 Flash Lite** → transcription, multimodal report, evidence-grounded coaching, voice feedback
- **Sarvam Bulbul v3** → Indian-English text-to-speech
- **Sarvam Saaras v4** → speech-to-text
- **MediaPipe FaceLandmarker + PoseLandmarker** → browser-side face/pose landmarks
- **Local DSP** → microphone-independent audio signal analysis
- **PostgreSQL + pgvector** → 768-dimensional evidence retrieval
- **LangGraph** → plan → retrieve → assess → verify → retry → coach → finalize
- **Hybrid retrieval + verifier** → evidence control, coverage, citation precision, confidence

One-line differentiator:

> The product is not “an AI that gives a teaching score.” It is “an AI that gives a score only when it can show timestamped evidence, and says ‘insufficient evidence’ when it cannot.”

---

## 1. System at a Glance

```text
User
  → React frontend
  → browser recording / transcript / reference
  → MediaPipe vision (optional)
  → local audio DSP (optional)
  → Gemini multimodal report
  → PostgreSQL report
  → RAG indexing + LangGraph coach
  → evidence verification
  → coaching report + citations + confidence
  → Voice Coach (Sarvam TTS/STT + Gemini feedback)
```

```text
Classroom recording
  → transcript
  → chunking
  → embeddings
  → pgvector + BM25 hybrid retrieval
  → rubric-specific evidence
  → Gemini assessment
  → verifier
  → retry if coverage low
  → coaching plan
  → final report
```

---

## 2. What Is Actually AI vs Heuristic

This distinction matters in interviews. Do not claim every feature is a neural model.

| Component | Type | What it actually is | Honest framing |
|---|---|---|---|
| Transcription | Generative AI | Gemini multimodal audio-to-text | Real AI, with fallback |
| Report generation | Generative AI | Gemini structured JSON generation | Real AI |
| Evidence coach | Generative AI + RAG | Gemini + retrieval + verifier | Real AI with guardrails |
| Voice feedback | Generative AI | Gemini score + notes | Real AI |
| TTS | Neural speech | Sarvam Bulbul v3 | Real AI voice |
| STT | Neural speech | Sarvam Saaras v4 | Real AI voice |
| Face landmarks | Pretrained CV | MediaPipe FaceLandmarker | Real CV model |
| Pose landmarks | Pretrained CV | MediaPipe PoseLandmarker Lite | Real CV model |
| Gaze/reading proxy | Heuristic | Eye blendshape threshold | Proxy, not true gaze estimation |
| Board work proxy | Heuristic | Wrist/pose geometry + stickiness | Proxy, not object detection |
| Pause detection | DSP | RMS threshold | Signal processing, not ML |
| Pitch estimate | DSP | Zero-crossing rate | Approximate, not CREPE/pYIN |
| Speaking pace | Heuristic | Pitch-based mapping | Estimate, not word-level rate |
| Feynman checker | Heuristic | Readability + jargon + examples | Local practice only |
| Voice local score | Heuristic | Keyword + length scoring | Fallback when Gemini unavailable |
| RAG embeddings | Neural or fallback | Gemini embeddings or local hash | 768-d |
| BM25 | Classical IR | PostgreSQL full-text search | Lexical retrieval |
| Verifier | Heuristic | Quote match + token overlap + keyword support | Not NLI |
| Confidence | Heuristic | Weighted formula | Not calibrated probability |

Interview line:

> “I separate model outputs from proxies. A MediaPipe smile blendshape is not ‘happiness’; it is a weak expression proxy. That is why expression is private practice only and never a punitive formal score.”

---

## 3. High-Level Architecture

```text
Frontend
  → Home
  → Dashboard
  → Upload & Analyse
  → Audio Analysis
  → Report Detail
  → Voice Coach
  → Insights
  → Live Monitor
  → Profile / Auth

Frontend AI calls
  → Gemini for upload transcription / report / audio report
  → API for server-side coach, voice feedback, TTS, STT

API
  → Express
  → JWT auth
  → PostgreSQL
  → pgvector
  → Gemini server SDK
  → Sarvam REST
  → LangGraph

Database
  → teachers
  → reviews
  → reports
  → ai_chunks
  → ai_runs
  → ai_run_steps
  → ai_evidence
  → ai_eval_runs
  → coaching_goals
```

---

## 4. Feature-by-Feature Click-Through

### 4.1 Home

Click:

- **Start an evaluation** → `/textanalysis`
- **View sample report** → latest/richest saved report
- **Open the analyser** → `/textanalysis`
- **Upload a lecture** → `/textanalysis`

What the user sees:

- product pitch
- sample report card
- feature grid
- how-it-works section
- live/demo badges

AI relevance:

- Home is not an AI page.
- It demonstrates that the system has a real saved report, not only a landing page.

---

### 4.2 Login

Click:

- seeded demo button → fills `demo@parikshak.ai / demo123`
- role tabs → student / teacher / admin
- sign in

Output:

- PostgreSQL-backed session
- role-aware navigation

AI relevance:

- AI reports are tied to a user and teacher.
- Auth protects AI runs, goals and saved evidence.

---

### 4.3 Dashboard

Click:

- **New evaluation** → Upload
- **Instructors** → Insights
- recent evaluation row → Report Detail
- top instructor row → Insights modal

Output:

- instructor count
- student reviews
- evaluation count
- average rating
- 7-day evaluation activity
- rating distribution
- top instructors
- recent evaluations
- evidence-grounded coach status

AI relevance:

- shows live AI mode: Gemini, embeddings, grounded runs, indexed chunks, Recall@5, citation precision.
- makes the AI system observable, not hidden.

---

### 4.4 Upload & Analyse

This is the core flow.

Click sequence:

1. Enter instructor name.
2. Enter subject.
3. Drop a video or audio file.
4. Wait for transcription.
5. Optionally upload a PDF or paste reference topics.
6. Review or edit transcript.
7. Click **Evaluate recording**.
8. Wait for report.
9. Click **Open full report** or **View evidence & trace**.
10. Click **Deep audio analysis** to carry the same file into the Audio page.

What happens behind the scenes:

```text
File
  → local transcript request to Gemini (if key)
  → fallback demo transcript if AI fails
  → video file: MediaPipe frame analysis
  → audio/video file: Gemini audio report
  → combined multimodal report
  → save to PostgreSQL
  → server-side grounded coach
  → report + evidence + confidence
```

What the user sees:

- instructor and subject
- recording preview
- transcript
- audio analysis card
- report score ring
- engagement/clarity/syllabus metrics
- video visual summary only if video was supplied
- qualitative analysis
- syllabus comparison
- audio analysis
- grounded coach summary
- evidence/coverage/precision badges

Important guardrail:

- If no video is supplied → video analysis is hidden and not hallucinated.
- If AI fails → report falls back to local demo mode and is labelled.

---

### 4.5 Audio Analysis

Click:

1. Drop audio/video.
2. Click **Analyse recording**.
3. Watch processing log.
4. Inspect waveform, pause bands, signal snapshot, pause inventory, cues, scores.

Output:

- waveform
- speech/silence ratio
- pause count
- longest pause
- average pause
- pauses over 1s
- pauses over 3s
- approximate pitch
- estimated pace
- noise/disturbance count
- pace control score
- pause control score
- noise control score
- coaching cues
- optional Gemini interaction summary

AI relevance:

- local DSP gives deterministic signal evidence
- Gemini adds interpretation when available
- local cues are generated from thresholds, not generative AI

---

### 4.6 Report Detail

Click:

- copy link
- JSON export
- print/PDF
- delete
- set weekly goal
- **Hear prompt** inside Voice Coach
- **Speak answer**
- **Check my answer**
- **Check explanation** inside Feynman drill
- **View evidence & trace**

Output:

- overall rating
- metric cards
- video summary
- qualitative text analysis
- audio interaction timeline
- weekly goal
- lesson evidence (teacher/student/silence)
- Voice Coach
- unified lesson timeline with citations
- Feynman teach-back
- evidence-grounded coach
- coaching plan
- LangGraph trace

AI relevance:

- report combines multimodal model output with evidence-linked RAG
- every rubric dimension can cite chunks
- confidence, coverage, citation precision are visible

---

### 4.7 Voice Coach

Click:

1. **Hear prompt** → Sarvam TTS speaks the coaching prompt.
2. **Speak answer** → microphone recording starts.
3. Wait up to 29 seconds.
4. Recording stops automatically or click **Stop listening**.
5. Sarvam STT transcribes.
6. Gemini scores the response.
7. **Coach read** shows score + notes.

Output:

- focus dimension
- prompt
- spoken audio
- transcript
- specificity score
- 2–3 coaching notes
- next prompt

Pipeline:

```text
Top coaching action
  → prompt generated
  → Sarvam Bulbul v3 speaks
  → MediaRecorder captures voice
  → base64
  → server
  → Sarvam Saaras v4 transcribes
  → Gemini scores specificity/timing/student action
  → feedback shown
```

Fallback:

- Sarvam unavailable → browser SpeechSynthesis + SpeechRecognition
- Gemini unavailable → local keyword/length rubric
- microphone unavailable → typed reflection

---

### 4.8 Insights

Click:

- search instructor
- filter topic
- sort by rating
- **Reviews & AI reports**
- student reviews tab
- AI evaluation reports tab
- submit review
- delete own review

Output:

- instructor cards
- average rating
- review list
- AI report history
- link to report detail

AI relevance:

- human reviews and AI reports are shown side by side
- AI is not treated as the only source of truth

---

### 4.9 Live Monitor

Click:

- **Start monitoring**
- allow camera
- watch gaze/movement/expression
- **Generate quick tip**
- **Stop**

Output:

- live camera preview
- gaze status
- movement intensity
- expression label
- practice focus score
- activity log
- coaching tip

AI relevance:

- MediaPipe runs in the browser
- nothing is uploaded or saved
- expression is private practice only
- live monitor is not used as a formal evaluation

---

### 4.10 Profile

Click:

- switch role
- light/dark mode
- change password
- quick links

Output:

- account/role
- connected services
- quick links

AI relevance:

- shows Gemini and auth status
- helps demo that the stack is live

---

## 5. Deep Working Mechanisms

### 5.1 Vision Pipeline

Models:

- MediaPipe FaceLandmarker
- MediaPipe PoseLandmarker Lite

Runtime:

- browser
- WebAssembly + GPU delegate
- model files from MediaPipe storage

Sampling:

```text
step = max(0.5 seconds, duration / 240)
```

So:

- short videos → at least 0.5s sampling
- long videos → max ~240 sampled frames
- user sees progress updates

Face signals:

```text
smile = average(mouthSmileLeft, mouthSmileRight)
happy if smile > 0.5
reading if average(eyeLookDownLeft, eyeLookDownRight) > 0.75
```

Pose signals:

```text
movement = Euclidean distance between consecutive nose landmarks
stationary if movement < 0.005
closed posture if wrist distance < 0.2 and wrists below shoulders
writing if either wrist above shoulder
pointing if wrist is far from shoulder horizontally
```

Sticky logic:

```text
writing/pointing persists for 4 frames
→ avoids flicker from single-frame landmark noise
```

Derived ratios:

```text
focusRatio = focused_sec / duration
readingRatio = reading_sec / duration
boardRatio = board_work_sec / duration
postureRatio = closed_posture_sec / duration
happyRatio = happy_sec / duration
```

Events:

- board work
- gesture
- emotion
- gaze
- engagement

Limitations:

- smile ≠ happiness
- eye-look-down ≠ reading
- wrist geometry ≠ board work detection
- single face only
- single pose only
- camera angle/lighting sensitive
- no speaker identification
- no actual object detection of the board
- browser CPU/GPU dependent
- video seeking per frame is slow for long recordings

Interview framing:

> “Vision is used as a weak behavioural prior, not as ground truth. The product deliberately avoids punitive emotion scoring because expression is culturally and contextually ambiguous.”

---

### 5.2 Audio DSP Pipeline

Decode:

```text
File → ArrayBuffer → Web Audio API decodeAudioData → PCM samples
```

Pause detection:

```text
frame = 0.1 seconds
RMS per frame
adaptive threshold = max(0.008, avgRMS × 0.38)
silence if frame RMS < threshold
pause if silence duration >= 0.5 seconds
```

Outputs:

- speech seconds
- silence seconds
- speech ratio
- pause count
- longest pause
- average pause
- pauses >= 1s
- pauses >= 3s

Pitch:

```text
zero crossings in chunk
pitch ≈ crossings × sampleRate / (2 × chunkLength)
keep only 60–500 Hz
```

Pace:

```text
estimatedPace = clamp(104 + (avgPitch − 150) × 0.22, 85, 172)
```

Segment analysis:

```text
30-second buckets
RMS + pitch per bucket
energy = bucketRMS / avgRMS
pitchRatio = bucketPitch / avgPitch
```

Segment labels:

- High energy if energy > 1.55
- Quiet if energy < 0.55
- Dynamic if pitchRatio > 1.12
- Steady if pitchRatio < 0.9
- Even otherwise

Disturbances:

```text
bucket RMS > avgRMS × 1.8 → noise spike
```

Scores:

```text
paceScore = clamp(10 − |pace − 120| / 12, 1, 10)
pauseScore = clamp(4 + 1.2 × pausesOver3s + 0.8 × min(4, longestPause), 1, 10)
noiseScore = clamp(10 − 1.5 × disturbances, 1, 10)
```

Limitations:

- RMS is not voice activity detection
- background noise can look like speech
- music can look like speech
- pauses are global, not question-aligned
- zero-crossing pitch is approximate
- pace is not words-per-minute
- no speaker diarization
- no language-aware phoneme analysis

Interview framing:

> “I use DSP for deterministic signal evidence and Gemini for semantic interpretation. I do not pretend RMS pause detection is question-level wait time.”

---

### 5.3 Gemini Transcription and Report Generation

Transcription:

```text
File < 18 MB
→ base64 inline audio
→ Gemini prompt: verbatim transcript
→ fallback demo transcript on failure
```

Why 18 MB:

- inline Gemini request practical limit
- larger files need a file API / chunking / server upload

Report prompt:

- teacher name
- subject hint
- visual metrics if video exists
- timeline events
- transcript excerpt
- optional reference PDF/text
- strict JSON schema

Guardrail:

- if no video → do not infer gaze/posture/body language
- set body_language_score null
- visual summary = “No video was supplied…”

Fallback:

- local heuristic report if Gemini fails
- UI labels it demo/fallback

Limitations:

- transcript can omit or hallucinate words
- audio quality affects output
- model can over-interpret tone
- inline audio limit
- no speaker diarization guarantee
- prompt-based JSON schema is not formal constrained decoding
- long transcripts truncated

---

### 5.4 RAG + LangGraph Coach

This is the most interview-worthy part.

Indexing:

```text
transcript
  → sentence split
  → 45–90 approximate token chunks
  → one-sentence overlap
  → proportional timestamp estimate
  → 768-d embedding
  → ai_chunks table

video events
  → event chunks

audio timeline
  → speaker/tone/audio chunks
```

Timestamp estimate:

```text
chunkStart = (charStart / totalChars) × duration
chunkEnd = (charEnd / totalChars) × duration
```

Why:

- transcript has no word timestamps
- proportional estimate is cheap and explainable
- limitation: drift when speech rate varies

Embeddings:

- Gemini `gemini-embedding-001` → 768-d
- fallback: local hashed 768-d embeddings
- stored in pgvector with HNSW cosine index

Hybrid retrieval:

```text
query
  → vector search top 24
  → BM25 full-text search top 24
  → reciprocal rank fusion
  → relevance =
      0.72 × semantic
    + 0.18 × lexical
    + 0.10 × normalized RRF
  → MMR-lite diversity penalty 0.25
  → top evidence
```

RRF:

```text
RRF score = 1 / (60 + rank + 1)
```

Why hybrid:

- vector catches semantic paraphrase
- BM25 catches exact teaching phrases like “wait three seconds”
- fusion is robust when one retriever fails

Diversity:

- near-duplicate transcript chunks would crowd out audio/event evidence
- MMR-lite penalizes similarity to already-selected chunks

Rubric dimensions:

1. Wait time
2. Question quality
3. Student talk and participation
4. Explanation clarity
5. Feedback and climate
6. Pacing and engagement

Each dimension has:

- description
- criteria
- research basis
- coaching moves
- keywords
- retrieval queries

LangGraph:

```text
START
  → plan
  → retrieve
  → assess
  → verify
  → retry if coverage < 0.75 and retryCount < 1
  → coach
  → finalize
  → END
```

Why a graph instead of one prompt:

- explicit stages
- retry based on evidence coverage
- traceable steps
- easier to debug
- citation verification before coaching
- can swap rule-based/Gemini assessment

Assessment:

- Gemini gets only retrieved evidence + rubric
- must cite evidence IDs
- insufficient evidence → score null
- no identity/gender/subject bias
- strict JSON

Verifier:

```text
quote in source content → supported
OR semantic token overlap >= 0.42 → supported
OR 2+ rubric keywords + overlap >= 0.10 → supported
OR 1 keyword + overlap >= 0.28 → supported
```

Metrics:

```text
coverage = dimensions with >=1 supported citation / total dimensions
citationPrecision = supported citations / total citations
```

Retry:

```text
if coverage < 0.75 and retryCount < 1:
  retrieve only missing dimensions
  expand query with rubric label + queries + keywords
  re-assess
```

Confidence:

```text
confidence =
  averageSelfConfidence × 0.45
+ coverage × 0.35
+ citationPrecision × 0.20
× modePenalty
```

Mode penalty:

- Gemini → 1.0
- rule-based → 0.85

Clamped to 0.05–0.98.

Final output:

- version
- rubric version
- mode/model
- overall score
- confidence
- summary
- six dimensions
- each with explanation + citations
- coaching actions
- grounding coverage/precision
- retrieval stats
- LangGraph trace
- disclaimer

Limitations:

- verifier is lexical, not NLI/entailment
- can accept weak citations
- can reject valid paraphrases
- confidence is heuristic, not calibrated
- timestamp estimates drift
- small rubric
- no student-level analytics
- no human gold-standard evaluation yet
- no speaker diarization guarantee

---

### 5.5 Voice Coach

Focus selection:

```text
top coaching action from aiCoach.coaching[0]
→ fallback to first scored dimension
→ fallback to “student talk”
```

Prompts:

1. “How will you do this differently?”
2. “What moment made this the right focus?”
3. “What exact words will you say in the first five minutes?”

Sarvam TTS:

```text
POST /api/ai/voice/speak
→ bulbul:v3
→ speaker priya
→ en-IN
→ 22050 Hz WAV base64
→ browser plays audio
```

Sarvam STT:

```text
MediaRecorder
→ webm/opus
→ base64
→ POST /api/ai/voice/transcribe
→ MIME normalized to audio/webm
→ saaras:v4
→ mode transcribe
→ transcript
```

Limits:

- Sarvam REST STT max 30 seconds
- UI auto-stops at 29 seconds
- MIME must be normalized because Sarvam rejects `audio/webm;codecs=opus`
- 4 MB JSON request limit

Gemini feedback:

```text
focus + prompt + response
→ strict JSON
→ score 0–100
→ 2–3 notes
```

Local feedback:

```text
score = clamp(
  46
  + min(22, words × 0.55)
  + actionHits × 4
  + timingHits × 3
  + studentHits × 3
  + evidenceHits × 2
  − vagueWords × 4,
  42,
  97
)
```

Notes triggered by:

- too few words
- no timing cue
- no student action
- no observable verb
- otherwise “Strong reflection”

Fallbacks:

- Sarvam TTS fail → browser SpeechSynthesis
- Sarvam STT fail → browser SpeechRecognition
- no microphone → typed reflection
- Gemini fail → local rubric

Interview framing:

> “Voice Coach is a closed-loop rehearsal system: it speaks a grounded prompt, captures the teacher’s answer, transcribes it, and scores whether the answer is specific, timed, and observable.”

---

### 5.6 Feynman Teach-Back Checker

Formula:

```text
words = tokenized words
sentences = split on punctuation
averageSentence = words / sentences
longWords = unique words > 12 chars, max 6
examples = regex hits for “for example”, “such as”, “imagine”, etc.
analogies = regex hits for “similar to”, “think of it as”, etc.
jargonPenalty = min(16, longWords × 3)
sentencePenalty = max(0, averageSentence − 16) × 1.6
score = clamp(86 − sentencePenalty − jargonPenalty + examples×5 + analogies×3, 35, 98)
```

Follow-up questions:

- Why does that step matter?
- What happens if we remove `<long word>`?
- Can you give a completely different example?

Limitations:

- not semantic
- can be gamed by adding “for example”
- no factual checking
- local practice only

---

### 5.7 Analytics and Insights

Not core AI, but useful context:

- reviews are human data
- AI reports are model data
- dashboard aggregates both
- instructor insights let users compare human ratings and AI reports

Interview point:

> “I keep human feedback and AI evaluation separate. The UI shows both, rather than collapsing them into one unverifiable score.”

---

## 6. AI Stack Matrix

| Layer | Technology | Input | Output | Why |
|---|---|---|---|---|
| Speech synthesis | Sarvam Bulbul v3 | text | WAV base64 | natural Indian-English voice |
| Speech recognition | Sarvam Saaras v4 | webm audio | transcript | Indian-English/Indic support |
| Multimodal reasoning | Gemini 3.1 Flash Lite | audio/transcript/reference | JSON report | one API for text + audio |
| Embeddings | Gemini embedding-001 | text | 768-d vector | semantic retrieval |
| Vector DB | PostgreSQL + pgvector | vectors | nearest chunks | self-hosted, SQL + vector |
| Lexical retrieval | PostgreSQL FTS/BM25 | query | ranked chunks | exact phrase recall |
| Agent orchestration | LangGraph | state graph | traceable pipeline | retries and verification |
| Vision landmarks | MediaPipe | video frames | face/pose landmarks | browser CV |
| Audio DSP | Web Audio API | PCM | RMS/pause/pitch | deterministic signal metrics |
| Evaluation | custom harness | labelled cases | Recall@5, MRR, coverage, precision | measurable retrieval quality |
| Auth | PostgreSQL + JWT | login | session | AI endpoints protected |

---

## 7. Evaluations

### 7.1 Retrieval Benchmark

Dataset:

- 5 hand-labelled classroom transcripts
- 27 dimension-level queries
- 6 rubric dimensions

Metrics:

- Recall@5
- MRR
- evidence coverage
- citation precision
- confidence
- insufficient rate
- retrieval latency

Latest stored run in the repo:

| Metric | Value |
|---|---:|
| Cases | 5 |
| Queries | 27 |
| Recall@5 | 1.00 |
| MRR | 0.963 |
| Evidence coverage | 1.00 |
| Citation precision | 1.00 |
| Avg retrieval latency | 5.73 ms |
| Embedding mode | local hashed 768-d fallback |

Important honesty:

- This stored eval was run with the **local-hash fallback**, not Gemini embeddings.
- It measures retrieval/verifier behaviour, not pedagogical truth.
- 5 cases is a smoke test, not a research benchmark.
- Re-run after enabling Gemini embeddings for updated numbers.
- It does not evaluate Gemini report quality or Sarvam voice quality.

### 7.2 What Is Not Yet Evaluated

- Gemini vs human rubric agreement
- inter-rater reliability
- ASR word error rate on classroom audio
- diarization accuracy
- wait-time detection accuracy against human labels
- vision landmark accuracy in real classrooms
- voice coach score calibration
- bias across accents, languages, gender, subject
- student outcomes
- teacher behaviour change over time

### 7.3 How I Would Evaluate Next

```text
Gold set
  → 50–100 classroom clips
  → human transcript + speaker labels + wait-time labels
  → human rubric scores from 2 raters
  → compare AI vs human

Metrics
  → ASR WER
  → diarization DER
  → wait-time MAE
  → rubric Cohen's kappa / ICC
  → citation precision/recall
  → calibration error
  → subgroup fairness
```

---

## 8. Guardrails and Safety

### 8.1 Evidence Guardrails

- model must score only from retrieved evidence
- every dimension must cite evidence IDs
- insufficient evidence → score null
- verifier checks quote/overlap/keyword support
- retry if coverage < 0.75
- confidence and coverage shown
- human-review disclaimer

### 8.2 Product Guardrails

- no punitive emotion scoring
- expression is private practice only
- live monitor does not upload/save
- no identity/gender/subject bias in rubric prompt
- no formal evaluation from weak visual proxies
- AI report is labelled “AI report” / “Demo report”
- fallback modes are labelled
- no-video reports do not invent body language
- human reviews remain visible alongside AI reports

### 8.3 Engineering Guardrails

- server-side Gemini and Sarvam keys
- API keys not in chat/browser for server features
- 4 MB JSON body limit
- 18 MB inline transcription limit
- Sarvam STT 29-second auto-stop
- MIME normalization
- CORS allowlist
- Helmet headers
- JWT auth for coach/workspace/goals
- auth rate limit
- JSON error handler
- graceful fallbacks

### 8.4 Security Caveats

- the upload analysis still uses `VITE_EXTERNAL_API_KEY` in the browser
- this key is visible in the built JS
- for production, move upload transcription/report generation behind the server
- AI routes need dedicated rate limiting and cost budgets
- classroom recordings may contain minors → consent, retention, access control and deletion policy are required
- no PII redaction yet
- no regional data residency guarantee
- no audit log for who viewed which recording

Interview line:

> “I use server-side keys for coach and voice. The upload analysis still uses a browser key for demo convenience, and I would move it server-side before production because a VITE key is visible to users.”

---

## 9. Pros of the Project

### AI/ML strengths

- multimodal: vision + audio + transcript + reference
- evidence-grounded, not just a score
- retrieval is rubric-specific
- hybrid retrieval is more robust than vector-only
- retry loop based on coverage
- citations and confidence are visible
- fallbacks make the demo resilient
- voice coach closes the loop from diagnosis to rehearsal
- honest separation of model output vs proxy
- no punitive emotion scoring

### Engineering strengths

- self-hosted PostgreSQL + pgvector
- no Neon required
- LangGraph trace persisted
- ai_runs / ai_run_steps / ai_evidence for auditability
- server-side voice APIs
- browser-side vision for privacy
- local DSP works offline
- seeded demo data
- clear UI labelling

### Product strengths

- recruiter-friendly demo
- sample report
- real AI path and local fallback
- reports are actionable
- weekly goal + follow-up
- human reviews + AI reports side by side

---

## 10. Cons and Limitations

### AI limitations

- Gemini 3.1 Flash Lite is fast/cheap but not the strongest model
- no formal constrained decoding; prompt-based JSON can fail
- ASR can hallucinate or omit
- no true speaker diarization in the default path
- wait-time detection is not question-aligned
- visual proxies are noisy
- verifier is lexical, not entailment
- confidence is heuristic, not calibrated
- no human gold-standard evaluation yet
- no bias/fairness evaluation
- no student outcome data

### Product limitations

- report is coaching, not formal teacher evaluation
- vision is private practice only, but users may over-trust it
- voice coach is English/Indian-English oriented
- no multilingual UI
- no live streaming AI
- no real-time classroom diarization
- no mobile app
- sample report timeline is behind auth for guests
- Live Monitor removed from primary nav, so it is less discoverable
- audio server is optional and not deployed
- no export to LMS/SIS
- no school admin analytics

### Engineering limitations

- upload AI key in browser
- AI routes lack dedicated rate limiting
- no async job queue for long recordings
- no object storage for large media
- no retry/backoff for Gemini 503 beyond model candidates
- no cached embeddings per transcript
- no model version pinning at report level beyond model name
- no structured logging/metrics dashboard
- no load testing
- no CI for AI regression tests
- no privacy consent flow

---

## 11. What Is Currently Not Working Well Enough

| Area | Current state | Why it matters | Better approach |
|---|---|---|---|
| Speaker diarization | Local timeline often labels segments “Teacher”; Gemini timeline may infer speakers | Student talk and wait time depend on speaker turns | Add Pyannote/WhisperX/Sarvam batch diarization |
| Wait time | Keyword/pause based, not aligned to questions | Wait time is a core rubric dimension | Question detection + diarization + pause alignment |
| ASR | Gemini inline audio, no WER benchmark | Hallucination/omission affects scores | Evaluate Whisper/Sarvam/Gemini on classroom audio |
| Vision | Landmark proxies for gaze/board work | Noisy in real classrooms | Add object detection/board tracking, calibrate per camera |
| Emotion | Smile blendshape only | Culturally ambiguous | Keep private; avoid formal scoring |
| Verifier | Lexical overlap | Can accept weak citations | Add NLI/entailment or LLM verifier with human audit |
| Confidence | Hand-weighted formula | Not calibrated | Calibrate on labelled data, report ECE |
| Eval set | 5 cases, local-hash | Too small for claims | 50–100 clips, human rubric, subgroup analysis |
| Voice coach | English/Indian-English, REST 30s | Not multilingual, not real-time | Sarvam streaming/WebSocket, language selector |
| Upload AI key | Browser VITE key | Exposed in bundle | Server-side proxy |
| AI rate limits | No dedicated limiter | Cost abuse risk | Per-user AI quotas + retry/backoff |
| Long recordings | Inline audio limit | Large files fail | Chunked upload + batch ASR |
| Guest timeline | Requires sign-in | Sample report less complete | Public read-only sample timeline |
| Live Monitor | Hidden from nav | Feature less visible | Add inside Analyse as optional practice mode |
| Model availability | 2.5 unavailable; 3.8/3.5 unstable during session | Reliability | Model fallback chain + status banner |

---

## 12. Interview Q&A

> Format: Question → concise reasoning answer.
>
> Use arrows to show causal chains.

### A. Architecture and Product

**Q1. What is Parikshak AI in one sentence?**
A multimodal classroom coaching system → transcript + audio + vision → Gemini reasoning → evidence-grounded rubric → actionable coaching → voice rehearsal.

**Q2. Why not just send the whole transcript to Gemini?**
Long transcript → context dilution + lost evidence + no timestamps → chunk + retrieve rubric-specific evidence → cite chunks → verify support → more grounded coaching.

**Q3. What is the core differentiator?**
Not a score → evidence-linked score → every dimension cites timestamped chunks → verifier + coverage + confidence → human can audit.

**Q4. Why combine vision, audio and text?**
Teaching is multimodal → explanation quality in text, pacing/pauses in audio, gaze/board work in video → fusion gives a richer picture than any single channel.

**Q5. What part is real AI vs heuristic?**
Gemini for transcription/report/coach/voice feedback, Sarvam for TTS/STT, MediaPipe for landmarks → heuristics for pause/pitch/pace/Feynman/local fallback → I label them honestly.

**Q6. Why use LangGraph instead of one chain?**
Need explicit stages → plan/retrieve/assess/verify/retry/coach/finalize → retry depends on coverage → traceability and debugging.

**Q7. Why PostgreSQL + pgvector instead of a vector DB?**
Small/medium data → SQL + vector + full-text + auth in one store → fewer moving parts → pgvector HNSW is enough → can move to dedicated vector DB later.

**Q8. Why no Neon?**
Local Docker PostgreSQL is enough → same Postgres protocol → Neon is optional hosting, not an architectural requirement.

**Q9. What is the demo fallback strategy?**
Gemini/Sarvam unavailable → local DSP + local heuristic report + browser speech + labelled demo mode → demo never hard-fails.

**Q10. What would break first at scale?**
Long recordings + inline Gemini audio + synchronous requests + no queue → move to object storage + async workers + batch ASR + cached embeddings.

---

### B. AI/ML Strategy

**Q11. Why Gemini?**
One multimodal API → audio + text + images/PDF in one place → structured JSON → good for rapid prototyping → server SDK + browser fallback.

**Q12. Why Gemini 3.1 Flash Lite?**
2.5 was unavailable to new users → 3.8/3.5 were overloaded during testing → 3.1 Flash Lite was stable → latency/cost tradeoff.

**Q13. Why not fine-tune a model?**
No labelled classroom dataset → fine-tuning before evaluation is premature → first build eval set and retrieval/verifier → then consider fine-tuning.

**Q14. Why use RAG instead of fine-tuning for the rubric?**
Rubric changes → retrieval updates immediately → fine-tuning would need retraining → RAG also gives citations.

**Q15. What is the role of the rubric?**
Six teaching dimensions → wait time, question quality, student talk, clarity, feedback climate, pacing → each has criteria, research basis, keywords, queries, coaching moves.

**Q16. Why six dimensions?**
Coverage of classroom discourse research → manageable for teachers → each maps to observable evidence → avoids a single opaque score.

**Q17. How do you prevent hallucinated topics?**
System prompt says use only transcript/evidence → no-video guard → strict JSON → citations required → verifier → insufficient evidence.

**Q18. How do you handle uncertainty?**
Score null when evidence insufficient → confidence/coverage shown → missing dimensions listed → human review disclaimer.

**Q19. What is a “grounded” score?**
Score tied to retrieved evidence → citation IDs → verifier checks support → not just model self-report.

**Q20. Why not use a single LLM judge?**
Single judge → self-consistency and citation hallucination risk → retrieval + verifier + retry + confidence adds checks.

**Q21. How would you improve pedagogical validity?**
Human rubric labels → two raters → kappa/ICC → compare AI vs human → calibrate confidence → refine rubric.

**Q22. How would you handle multiple languages?**
Sarvam supports Indic languages → add language selector → language-specific prompts/rubric → evaluate per language → avoid English-only assumptions.

**Q23. What is the biggest AI risk?**
Over-trusting a plausible report → mitigation: evidence, confidence, coverage, human review, no punitive use.

**Q24. What is the biggest ML opportunity?**
Question-aligned wait-time and student-talk analytics with real diarization → high pedagogical value.

**Q25. What would you remove if you had to simplify?**
Live Monitor and Feynman drill → keep Upload → RAG coach → Voice Coach → core loop.

---

### C. Computer Vision

**Q26. Which vision models are used?**
MediaPipe FaceLandmarker and PoseLandmarker Lite → browser-side → blendshapes + landmarks.

**Q27. Why browser-side vision?**
Privacy → no video upload → low latency → no GPU server → good for private practice.

**Q28. How many frames are sampled?**
`step = max(0.5s, duration/240)` → max ~240 frames → balance accuracy and speed.

**Q29. How is “reading” detected?**
Average eyeLookDown blendshape > 0.75 → proxy for looking down → not true gaze tracking.

**Q30. How is “board work” detected?**
Wrist above shoulder + sticky 4 frames → board work proxy → not actual board object detection.

**Q31. How is movement measured?**
Euclidean distance between consecutive nose landmarks → normalized intensity → stationary if < 0.005.

**Q32. Why sticky logic?**
Landmark jitter → single-frame false positives → 4-frame persistence → smoother events.

**Q33. What are the vision limitations?**
Lighting, camera angle, occlusion, single face, single pose, no object detection, no cultural context, smile ≠ happiness.

**Q34. Is emotion recognition scientifically valid?**
No → facial expression is ambiguous → product uses it only for private practice → not punitive → no formal evaluation.

**Q35. How would you improve vision?**
Add board/object detection, multi-face tracking, calibration, temporal smoothing, camera-invariant normalization, human validation.

**Q36. Why not use a heavy video transformer?**
Latency/cost/privacy → browser MediaPipe is enough for weak signals → heavy model would need server GPU and more labelled data.

**Q37. How do you handle multiple people?**
Currently numFaces=1, numPoses=1 → limitation → future multi-person tracking + speaker association.

**Q38. How do you map vision to pedagogy?**
Board work/gaze/movement → engagement and delivery proxies → combined with transcript/audio → never a standalone formal score.

**Q39. What if the video is missing?**
Skip vision → no body-language score → prompt guard prevents hallucination → UI hides video summary.

**Q40. What if MediaPipe fails?**
Show error → continue with transcript/audio → report still generates → labelled.

---

### D. Audio and Voice

**Q41. How is speech/silence detected?**
0.1s RMS frames → adaptive threshold `max(0.008, avgRMS×0.38)` → silence below threshold → pauses >= 0.5s.

**Q42. How is pitch estimated?**
Zero-crossing rate → `crossings × sampleRate / (2 × chunkLength)` → 60–500 Hz → approximate.

**Q43. How is pace estimated?**
`clamp(104 + (avgPitch−150)×0.22, 85, 172)` → pitch-based proxy, not WPM.

**Q44. Why not use WebRTC VAD or Silero?**
Simple DSP is deterministic and dependency-free → VAD would improve speech/silence → future improvement.

**Q45. How do you detect noise spikes?**
Segment RMS > 1.8× average → disturbance segment → noise score penalty.

**Q46. What is the pause score?**
`4 + 1.2×pausesOver3s + 0.8×min(4,longestPause)` → rewards 3s+ thinking pauses.

**Q47. What is the pace score?**
`10 − |pace−120|/12` → 120 bpm ideal → penalizes too fast/slow.

**Q48. Why Sarvam TTS?**
Natural Indian-English voice → `bulbul:v3` → speaker `priya` → en-IN → 22050 Hz WAV.

**Q49. Why Sarvam STT?**
Indian-English/Indic support → `saaras:v4` → transcribe mode → REST under 30s.

**Q50. Why 29-second auto-stop?**
Sarvam REST limit is 30s → stop at 29s → avoid 400 error → user gets transcript.

**Q51. What was the MIME bug?**
MediaRecorder emits `audio/webm;codecs=opus` → Sarvam only accepts `audio/webm` → normalize by stripping codecs.

**Q52. How does Voice Coach score an answer?**
Gemini: strict JSON score + notes → fallback local: length + action/timing/student/evidence keywords − vague words.

**Q53. How does browser fallback work?**
Sarvam fail → SpeechSynthesis + SpeechRecognition → no API needed → Chrome/Edge best.

**Q54. How do you handle 30s+ answers?**
Current: auto-stop at 29s → future: chunk audio or streaming STT.

**Q55. How would you do real-time voice coaching?**
WebSocket/WebRTC → streaming ASR → partial transcripts → VAD → Gemini streaming → low-latency TTS.

**Q56. How do you prevent voice coach misuse?**
Short prompts, 29s limit, no recording stored, local fallback, human-review framing.

**Q57. What is the voice coach’s pedagogical theory?**
Rehearsal + specificity → teacher verbalizes an observable action → feedback checks timing/student action → closes the loop from diagnosis to practice.

**Q58. How would you measure voice coach effectiveness?**
Pre/post action specificity ratings → human rubric → whether teacher implements the action → classroom follow-up.

**Q59. What if Sarvam produces poor audio?**
Fallback to browser TTS → eventually add voice selection/speed/language UI.

**Q60. Why not use a custom TTS?**
Sarvam already provides high-quality Indian-English voices → custom TTS needs data and infra → not the bottleneck.

---

### E. RAG, Retrieval and Verification

**Q61. How does chunking work?**
Sentence split → 45–90 approximate tokens → one-sentence overlap → proportional timestamps.

**Q62. Why overlap?**
Evidence can straddle sentence boundaries → overlap preserves context → avoids missing a key phrase.

**Q63. How are timestamps assigned?**
Character position / total characters × duration → approximate → limitation: speech rate variation.

**Q64. What is indexed?**
Transcript chunks + video event chunks + audio timeline chunks.

**Q65. Why 768 dimensions?**
Gemini embedding output + pgvector schema → 768-d → HNSW cosine index.

**Q66. What is hybrid retrieval?**
Vector top 24 + BM25 top 24 → RRF fusion → weighted relevance → MMR-lite diversity.

**Q67. Why BM25?**
Catches exact teaching phrases like “wait three seconds” that embeddings may blur.

**Q68. Why RRF?**
Different rank scales → reciprocal ranks → robust fusion → no score normalization needed.

**Q69. Why weights 0.72/0.18/0.10?**
Semantic primary → lexical secondary → rank fusion tertiary → tuned heuristic, not learned.

**Q70. What is MMR-lite?**
Penalize candidate similarity to already-selected evidence → diversity → transcript + event + audio context.

**Q71. What does the verifier do?**
Checks each citation → quote match or token overlap or keyword support → marks supported/unsupported.

**Q72. What is coverage?**
Fraction of dimensions with at least one supported citation.

**Q73. What is citation precision?**
Supported citations / total citations.

**Q74. When does retry happen?**
Coverage < 0.75 and retryCount < 1 → retrieve missing dimensions with expanded query.

**Q75. What is confidence?**
`0.45×self-confidence + 0.35×coverage + 0.20×citationPrecision` × mode penalty.

**Q76. Why is confidence not a probability?**
Hand-weighted formula → not calibrated → should be calibrated with labelled data and ECE.

**Q77. What is the biggest RAG weakness?**
Lexical verifier + approximate timestamps + small eval set + no NLI.

**Q78. How would you improve retrieval?**
Better chunking, query expansion, cross-encoder reranker, NLI verifier, human-labelled eval, cache embeddings.

**Q79. How would you handle long reports?**
Hierarchical chunking → section-level retrieval → map-reduce summarization → preserve citations.

**Q80. How do you avoid duplicate evidence?**
Set of evidence IDs + MMR-lite + one-sentence overlap → still some duplication possible.

**Q81. What is persisted for audit?**
ai_runs, ai_run_steps, ai_evidence, report.ai_coach, report.ai_run_id.

**Q82. How would you audit a bad score?**
Open report → evidence → chunk IDs/timestamps → run trace → verify citation support → compare rubric.

**Q83. Why LangGraph retry instead of always two passes?**
Cost/latency → only retry when coverage is low → one retry max → avoids loops.

**Q84. What if Gemini returns invalid JSON?**
Parser strips fences → extracts JSON object → otherwise fallback rule-based assessment.

---

### F. Evaluation and Metrics

**Q85. What is evaluated now?**
Retrieval Recall@5, MRR, evidence coverage, citation precision, confidence, retrieval latency, insufficient rate.

**Q86. What is not evaluated?**
Pedagogical correctness, ASR WER, diarization, fairness, student outcomes, voice coach calibration.

**Q87. Why Recall@5?**
For each dimension query, is a relevant classroom moment in top 5? → measures retrieval usefulness.

**Q88. Why MRR?**
Rewards relevant evidence appearing earlier → rank-sensitive.

**Q89. Why coverage?**
A dimension without evidence cannot be trusted → coverage measures evidence availability.

**Q90. Why citation precision?**
Checks whether cited evidence actually supports the claim → guards against citation hallucination.

**Q91. What is the limitation of the current eval?**
5 synthetic cases → local-hash embeddings → not representative → smoke test only.

**Q92. How would you build a gold set?**
Collect diverse classroom clips → human transcript + speaker labels + wait-time labels → two raters score rubric → adjudicate disagreements.

**Q93. What metric for wait time?**
Mean absolute error vs human-labelled seconds → plus classification of 3s+ pauses.

**Q94. What metric for diarization?**
Diarization error rate (DER) → speaker confusion + false alarm + missed speech.

**Q95. What metric for ASR?**
Word error rate (WER) → per subject/accent/language.

**Q96. What metric for coaching quality?**
Human rubric for specificity, feasibility, evidence alignment → inter-rater reliability.

**Q97. What metric for fairness?**
Subgroup metric deltas across accent, gender, subject, language → error parity.

**Q98. How would you calibrate confidence?**
Bin predictions → compare confidence to accuracy → expected calibration error → isotonic/Platt scaling.

---

### G. Guardrails, Ethics and Privacy

**Q99. How do you prevent defamatory scores?**
Evidence-only → citations → insufficient evidence → confidence/coverage → human review → no punitive use.

**Q100. How do you handle teacher identity bias?**
Prompt says no identity/gender/subject/writing-style bias → rubric focuses on observable evidence → still needs fairness eval.

**Q101. How do you handle student privacy?**
Current: browser vision, no upload; audio/video may go to Gemini/Sarvam → production needs consent, retention, deletion, access control, PII redaction.

**Q102. Is emotion detection ethical?**
Risky → culture/context/personality bias → product uses expression only in private practice → no formal evaluation.

**Q103. How do you avoid “AI grading teachers” harm?**
Coaching, not punishment → evidence + confidence + human review → teacher agency → no automated employment decisions.

**Q104. What about minors in recordings?**
Requires explicit consent/assent → data minimization → retention policy → secure storage → no public sharing.

**Q105. Where are keys stored?**
Server-side for Gemini coach/voice and Sarvam → browser `VITE_EXTERNAL_API_KEY` for demo upload → production should proxy.

**Q106. What if the model is wrong?**
Show evidence → user can inspect → report is advisory → delete/re-run → confidence signals uncertainty.

**Q107. What is the human-in-the-loop design?**
AI proposes → evidence shown → teacher reviews → sets a goal → next lesson compares → human decides.

**Q108. How would you add consent?**
Explicit recording consent → purpose limitation → retention period → delete button → audit log.

---

### H. Failure Modes and Scenario Questions

**Q109. Gemini returns 503. What happens?**
Fallback to rule-based assessment → UI labels fallback → no crash → retry later.

**Q110. Gemini returns invalid JSON. What happens?**
Strip fences → extract braces → parse → else fallback report.

**Q111. Sarvam TTS fails. What happens?**
Browser SpeechSynthesis → prompt still spoken.

**Q112. Sarvam STT fails. What happens?**
Browser SpeechRecognition → or typed reflection.

**Q113. Microphone denied. What happens?**
Error message → typed reflection path remains.

**Q114. Audio file cannot decode. What happens?**
Error message → ask for MP3/WAV/M4A → no crash.

**Q115. Video analysis fails. What happens?**
Transcript/audio report still runs → notice says video unavailable.

**Q116. No transcript. What happens?**
Evaluate blocked → user must wait or paste transcript.

**Q117. Teacher name missing. What happens?**
Report still generates → warning → not saved to profile.

**Q118. No video. What happens?**
Skip vision → hide body-language card → prompt forbids visual claims.

**Q119. No syllabus reference. What happens?**
Coverage inferred from transcript → labelled as no reference supplied.

**Q120. Long video. What happens?**
Max ~240 sampled frames → progress may be slow → limitation.

**Q121. Long audio. What happens?**
Gemini inline limit 18 MB → fallback demo → limitation.

**Q122. Sarvam answer > 30s. What happens?**
UI auto-stops at 29s → partial answer → limitation.

**Q123. Uploaded file > 18MB. What happens?**
Skip Gemini audio/report → fallback or warning → limitation.

**Q124. Database down. What happens?**
API health degraded → auth/save fails → frontend shows errors.

**Q125. Key revoked. What happens?**
Gemini/Sarvam calls fail → fallbacks → UI labels local/demo.

**Q126. Interviewer says “This is just an LLM wrapper.” How do you respond?**
Point to multimodal fusion, MediaPipe CV, DSP, hybrid RAG, LangGraph retry, verifier, eval harness, persisted evidence/trace, fallbacks and product guardrails → it is a system, not one prompt.

**Q127. Interviewer says “Your emotion detection is unscientific.” How do you respond?**
Agree → it is a weak expression proxy → not used for formal evaluation → private practice only → no punitive score → future validation.

**Q128. Interviewer says “Your confidence score is made up.” How do you respond?**
Correct → it is a heuristic, not calibrated → visible as a signal, not probability → next step is calibration on labelled data.

**Q129. Interviewer says “Your RAG eval is too small.” How do you respond?**
Agree → 5 cases is a smoke test → results are not claims of validity → next step is 50–100 human-labelled clips, inter-rater reliability, subgroup analysis.

**Q130. Interviewer asks “What would you do with 3 months?”**
1) gold dataset + human rubric; 2) real diarization + wait-time alignment; 3) server-side AI + quotas; 4) NLI verifier + calibration; 5) multimodal eval + fairness; 6) teacher behaviour-change study.

---

### I. Scaling and Production

**Q131. How would you deploy this?**
Frontend on Vercel/Netlify → API on Render/Fly/Railway → PostgreSQL on Neon/RDS → object storage for media → queue for long jobs → CDN.

**Q132. How would you handle 1000 concurrent uploads?**
Async queue → object storage → workers → batch ASR → rate limits → cached embeddings → progress events.

**Q133. How would you reduce Gemini cost?**
Cache transcript embeddings → retrieve only needed chunks → cheaper model for extraction → Gemini only for assessment/coaching → quotas.

**Q134. How would you reduce latency?**
Stream progress → chunk audio → parallel video/audio → precompute embeddings → smaller prompts → streaming TTS.

**Q135. How would you monitor quality?**
Log model/mode/latency/coverage/precision → dashboards → weekly eval → user feedback → alert on fallback rate.

**Q136. How would you handle model upgrades?**
Pin model version per run → shadow eval → compare metrics → gradual rollout → keep fallback.

**Q137. How would you store media?**
Object storage with signed URLs → encryption → retention policy → deletion job → no public buckets.

**Q138. How would you protect AI endpoints?**
JWT + per-user quota + rate limit + cost budget + abuse detection + size limits.

**Q139. How would you add multi-tenancy?**
School/org IDs → row-level security → isolated storage → per-tenant quotas → audit logs.

**Q140. How would you make it real-time?**
WebRTC audio → streaming ASR → VAD → partial transcripts → streaming rubric/coaching → low-latency TTS.

---

### J. Rapid Fire

**Q141. Embedding size?** → 768.
**Q142. Vector index?** → HNSW cosine.
**Q143. RRF constant?** → 60.
**Q144. Retrieval candidates?** → top 24 vector + top 24 BM25.
**Q145. Retrieval per dimension?** → 6.
**Q146. Chunk size?** → 45–90 approximate tokens.
**Q147. Overlap?** → one sentence.
**Q148. Rubric dimensions?** → 6.
**Q149. Max vision frames?** → ~240.
**Q150. Vision step?** → max(0.5s, duration/240).
**Q151. Pause threshold?** → max(0.008, avgRMS×0.38).
**Q152. Minimum pause?** → 0.5s.
**Q153. Audio segment?** → 30s.
**Q154. Noise spike?** → RMS > 1.8× average.
**Q155. Pitch range?** → 60–500 Hz.
**Q156. Pace clamp?** → 85–172 bpm.
**Q157. Gemini inline limit?** → 18 MB.
**Q158. Sarvam STT limit?** → 30s REST.
**Q159. UI auto-stop?** → 29s.
**Q160. JSON body limit?** → 4 MB.
**Q161. Coverage retry threshold?** → 0.75.
**Q162. Max retry?** → 1.
**Q163. Confidence weights?** → 0.45/0.35/0.20.
**Q164. Mode penalty?** → Gemini 1.0, rule-based 0.85.
**Q165. TTS model?** → bulbul:v3.
**Q166. TTS speaker?** → priya.
**Q167. STT model?** → saaras:v4.
**Q168. TTS sample rate?** → 22050 Hz.
**Q169. Voice coach max?** → 29s.
**Q170. Eval cases?** → 5.
**Q171. Eval queries?** → 27.
**Q172. Recall@5?** → 1.00.
**Q173. MRR?** → 0.963.
**Q174. Citation precision?** → 1.00.
**Q175. Embedding fallback?** → local hashed 768-d.

---

## 13. Scenario Answers

### Scenario 1: “A teacher challenges the score.”

Response:

1. Open the report.
2. Open the evidence panel.
3. Show the cited timestamped chunk.
4. Show coverage/citation precision.
5. Show confidence.
6. If evidence is weak, mark it as insufficient or re-run.

Reasoning:

```text
Score → evidence → timestamp → source quote → verifier → human review
```

### Scenario 2: “The transcript is wrong.”

```text
ASR error → wrong evidence → wrong score
```

Mitigation:

- show transcript
- allow manual correction
- re-run coach
- future: WER benchmark + better ASR

### Scenario 3: “The model says the teacher had poor body language, but there is no video.”

```text
No video → no visual evidence → prompt guard → body_language_score null → UI hides video section
```

This was explicitly fixed in the current code.

### Scenario 4: “Student talk is 5% but the lesson was interactive.”

```text
Speaker labels unreliable → student talk wrong
```

Mitigation:

- diarization
- manual speaker correction
- treat as low-confidence
- avoid overclaiming

### Scenario 5: “Wait time is 1s but the teacher waited 4s.”

```text
Global pause detection ≠ question-aligned wait time
```

Mitigation:

- question detection
- diarization
- align pause after question
- human-labelled eval

### Scenario 6: “Gemini is down during the demo.”

```text
Gemini 503 → fallback rule-based assessment → UI labels fallback → no crash
```

### Scenario 7: “Sarvam TTS is down.”

```text
Sarvam fail → browser SpeechSynthesis → prompt still spoken
```

### Scenario 8: “A student’s voice is in the recording.”

```text
No diarization in default path → speaker confusion
```

Mitigation:

- diarization
- speaker labels
- student-talk confidence
- manual correction

### Scenario 9: “A school wants to use this for formal teacher evaluation.”

Response:

> Current system is coaching, not formal evaluation. Before that, we need human validation, calibrated confidence, fairness testing, consent, retention policy, appeal process, and a clear policy that AI does not make employment decisions.

### Scenario 10: “A recruiter asks why this is AI/ML and not CRUD.”

Answer:

- MediaPipe CV
- local DSP
- Gemini multimodal reasoning
- Sarvam neural speech
- embeddings + pgvector
- hybrid retrieval
- LangGraph
- verifier
- eval harness
- calibrated? not yet, but measurable

---

## 14. 5-Minute Interview Demo Script

```text
1. Open Home
   → “This is a multimodal classroom coaching system.”

2. Click View sample report
   → show score, evidence, voice coach
   → “Every dimension is evidence-linked.”

3. Scroll to Voice Coach
   → Hear prompt → Sarvam
   → Speak answer → Sarvam STT
   → Check → Gemini feedback
   → “This closes the loop from diagnosis to rehearsal.”

4. Open Upload & Analyse
   → show Gemini connected
   → upload/paste transcript
   → Evaluate
   → show report + grounded coach

5. Open Dashboard
   → show Gemini status, grounded runs, coverage, precision

6. Open Insights
   → show human reviews + AI reports

7. Explain limitations honestly
   → diarization, wait time, verifier, eval size, privacy
```

---

## 15. Cheat Sheet

### Models

```text
Gemini 3.1 Flash Lite   → text/audio reasoning + JSON
Gemini embedding-001    → 768-d embeddings
Sarvam bulbul:v3        → TTS
Sarvam saaras:v4        → STT
MediaPipe FaceLandmarker
MediaPipe PoseLandmarker Lite
```

### Retrieval

```text
768-d → pgvector HNSW cosine
Hybrid → vector top 24 + BM25 top 24
Fusion → RRF k=60
Weights → 0.72 semantic + 0.18 lexical + 0.10 RRF
Diversity → MMR-lite 0.25
Per dimension → top 6
```

### Verification

```text
coverage = supported dimensions / total
citationPrecision = supported citations / total
retry if coverage < 0.75
confidence = 0.45×self + 0.35×coverage + 0.20×precision
```

### Audio

```text
frame 0.1s
pause threshold max(0.008, avgRMS×0.38)
pause >= 0.5s
pitch 60–500 Hz
pace clamp(104 + (pitch−150)×0.22, 85, 172)
segment 30s
noise > 1.8× avg
```

### Vision

```text
step max(0.5s, duration/240)
smile > 0.5
lookDown > 0.75
movement < 0.005
sticky 4 frames
```

### Voice

```text
TTS en-IN, priya, 22050 Hz
STT saaras:v4, transcribe
max 30s REST
UI auto-stop 29s
```

### Eval

```text
5 cases, 27 queries
Recall@5 1.00
MRR 0.963
coverage 1.00
citation precision 1.00
retrieval 5.73 ms
embedding local-hash (stored run)
```

---

## 16. What To Say If Challenged

### “Is this production-ready?”

> “It is demo-ready and architecture-ready, not production-ready. The AI path works end-to-end, but production needs server-side upload AI, async jobs, diarization, human eval, consent/retention, quotas and monitoring.”

### “What is the weakest part?”

> “Speaker diarization and question-aligned wait time. Without reliable speaker turns, student-talk and wait-time metrics are weaker than they look.”

### “What is the strongest part?”

> “Evidence-grounded coaching: retrieval, citations, verifier, retry, confidence and trace. The system can explain why it gave a score.”

### “Why should I trust the score?”

> “You should not trust it blindly. The UI shows evidence, coverage, citation precision and confidence, and the product is framed as coaching with human review.”

### “What is the AI innovation?”

> “Not a new model. The innovation is the system design: multimodal signals → rubric-specific hybrid retrieval → evidence verification → retry → voice rehearsal → measurable trace.”

---

## 17. Final Mental Model

```text
Perception
  → vision + audio + transcript

Reasoning
  → Gemini + rubric

Grounding
  → chunk + embed + retrieve + cite + verify

Uncertainty
  → insufficient evidence + coverage + confidence

Action
  → coaching plan + weekly goal + voice rehearsal

Safety
  → no punitive emotion + human review + fallbacks

Evaluation
  → Recall@5 + MRR + coverage + citation precision
```

If you remember one sentence:

> **Parikshak AI turns multimodal classroom evidence into auditable coaching, and when the evidence is weak it says so instead of inventing confidence.**
