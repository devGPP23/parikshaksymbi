export const RUBRIC_DIMENSIONS = [
  {
    id: "wait_time",
    label: "Wait time",
    description:
      "How long the teacher pauses after asking a question and after a student response, giving learners time to think.",
    criteria:
      "Wait time 1 is the pause after a question; wait time 2 is the pause after a student response. Research supports roughly 3–5 seconds for both. Short wait time reduces response length and participation, especially for quieter students.",
    researchBasis:
      "Rowe (1974, 1986) and Tobin (1986) found that 3–5 seconds of wait time increases response length, participation, reasoning quality, and achievement. IRIS Center summarises the same evidence.",
    coachingMoves: [
      "After each question, silently count to three before calling on anyone.",
      "After a student answers, pause before responding so the student can elaborate.",
      "Use think-pair-share to make wait time visible and routine.",
    ],
    keywords: ["wait", "pause", "silence", "think time", "count to", "three seconds", "five seconds", "seconds after"],
    queries: [
      "teacher asks a question then pauses before a student answers",
      "seconds of silence after question or student response",
      "teacher answers own question before students can think",
    ],
  },
  {
    id: "question_quality",
    label: "Question quality",
    description:
      "Balance of open-ended, higher-order questions versus closed recall questions, with follow-up and probing.",
    criteria:
      "Open-ended questions invite explanation, reasoning, comparison and prediction. Closed questions check recall. High-quality discourse uses open questions plus follow-up prompts such as 'why', 'how do you know', 'can you add to that'.",
    researchBasis:
      "Classroom discourse research links open-ended questioning, uptake and follow-up moves to richer student reasoning. Automated feedback on discourse moves has been shown to increase teachers' talk moves over time (ETR&D 2024).",
    coachingMoves: [
      "Replace one closed question with 'why' or 'how do you know?'",
      "After a correct answer, ask a follow-up that requires reasoning.",
      "Plan two open-ended questions before the lesson.",
    ],
    keywords: ["why", "how do you know", "explain", "what if", "predict", "compare", "reason", "question", "follow up"],
    queries: [
      "teacher asks open-ended why or how questions",
      "teacher asks closed recall questions with one right answer",
      "teacher follows up on a student response and asks them to explain",
    ],
  },
  {
    id: "student_talk",
    label: "Student talk and participation",
    description:
      "How much classroom talk belongs to students, whether participation is equitable, and whether students build on each other's ideas.",
    criteria:
      "Student talk should be substantive, not only chorused one-word answers. Teachers should distribute turns, invite quiet students, and connect student contributions. Teacher talk that dominates the lesson crowds out student reasoning.",
    researchBasis:
      "TeachFX-style talk analytics and classroom discourse studies show student talk is a key proxy for participation. Equitable participation interventions increase talk time for previously silent students (2025).",
    coachingMoves: [
      "Use a turn-and-talk before whole-class discussion.",
      "Ask one quiet student to restate a peer's idea.",
      "Track whether the same three students answer every question.",
    ],
    keywords: ["student", "students", "pair", "discuss", "share", "idea", "peer", "turn", "talk", "question"],
    queries: [
      "students explain their thinking or discuss with a partner",
      "student answers a question and the teacher responds",
      "teacher dominates the talking while students listen",
    ],
  },
  {
    id: "clarity",
    label: "Explanation clarity",
    description:
      "Structure, sequencing, examples and checks for understanding when explaining new content.",
    criteria:
      "Clear explanations state the goal, connect to prior knowledge, use concrete examples, and check understanding before moving on. Jargon should be unpacked and steps made explicit.",
    researchBasis:
      "Teacher clarity and checking for understanding are core practices in Danielson/CLASS-style frameworks and are consistently linked to student understanding.",
    coachingMoves: [
      "State the lesson goal in one sentence before explaining.",
      "Use a concrete example before the abstract rule.",
      "Ask a check-for-understanding question before independent practice.",
    ],
    keywords: ["for example", "first step", "next step", "because", "remember", "understand", "goal", "worked example"],
    queries: [
      "teacher explains a concept with an example and checks understanding",
      "teacher states the goal and connects to prior knowledge",
      "teacher moves on without checking whether students understood",
    ],
  },
  {
    id: "feedback_climate",
    label: "Feedback and climate",
    description:
      "Specific, encouraging feedback and respectful language that supports student persistence and belonging.",
    criteria:
      "Effective feedback is specific, actionable and focused on the work or reasoning. Encouraging and respectful language supports participation; vague praise or dismissive language does not.",
    researchBasis:
      "CLASS-style climate dimensions and feedback research emphasise warm, respectful interactions and specific feedback as supports for engagement and learning.",
    coachingMoves: [
      "Name exactly what was strong in a student's reasoning.",
      "Replace 'good job' with 'you justified the step, now connect it to the rule'.",
      "Thank a student for a partial idea and invite the class to build on it.",
    ],
    keywords: ["good reasoning", "thank you", "great", "exactly", "build on", "improve", "mistake", "encouraging", "well done", "nice work"],
    queries: [
      "teacher gives specific positive or corrective feedback to a student",
      "teacher uses encouraging and respectful language",
      "teacher dismisses or ignores a student contribution",
    ],
  },
  {
    id: "pacing",
    label: "Pacing and engagement",
    description:
      "Lesson momentum, transitions, and balance of explanation, practice and reflection.",
    criteria:
      "Pacing should match the cognitive demand: slower around new concepts, brisk around routine transitions. Long teacher monologues or unexplained transitions reduce attention.",
    researchBasis:
      "Classroom observation frameworks include pacing and lesson structure; engagement research shows attention drops during extended passive segments.",
    coachingMoves: [
      "Break a long explanation into two chunks with a quick check between them.",
      "Signal transitions explicitly and give a time limit for practice.",
      "End with a two-minute summary or exit ticket.",
    ],
    keywords: ["next we will", "next,", "then we will", "practice", "two minutes", "five minutes", "transition", "summary", "time limit"],
    queries: [
      "teacher transitions between explanation and practice with clear pacing",
      "long teacher monologue without a student activity",
      "teacher uses time limits or summarises the lesson",
    ],
  },
];


