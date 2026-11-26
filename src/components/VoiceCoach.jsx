import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Headphones,
  Mic,
  RefreshCw,
  Sparkles,
  Square,
  Volume2,
} from "lucide-react";
import { aiEnabled, requestGeminiJson } from "../services/ai";
import { coachApi, isBackendEnabled } from "../lib/api";
import { ScoreRing, StatusPill, cn } from "./ui/Primitives";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const blobToBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || "").split(",")[1] || "");
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

const localFeedback = (text, focusLabel) => {
  const clean = String(text || "").trim();
  const words = clean.match(/[\p{L}\p{N}']+/gu) || [];
  const lower = clean.toLowerCase();
  const actionHits = [
    "ask",
    "wait",
    "pause",
    "show",
    "model",
    "check",
    "turn",
    "pair",
    "example",
    "question",
    "invite",
    "count",
    "think",
    "explain",
    "write",
  ].filter((word) => lower.includes(word)).length;
  const timingHits = ["after", "before", "first", "then", "next", "minute", "second", "start", "end"].filter(
    (word) => lower.includes(word)
  ).length;
  const studentHits = ["student", "class", "learner", "child", "pair", "group"].filter((word) =>
    lower.includes(word)
  ).length;
  const evidenceHits = ["because", "when", "notice", "saw", "evidence", "timeline", "moment"].filter(
    (word) => lower.includes(word)
  ).length;
  const vague = ["more", "better", "improve", "try"].filter((word) => lower.includes(word)).length;

  const score = Math.round(
    clamp(
      46 +
        Math.min(22, words.length * 0.55) +
        actionHits * 4 +
        timingHits * 3 +
        studentHits * 3 +
        evidenceHits * 2 -
        vague * 4,
      42,
      97
    )
  );

  const notes = [];
  if (words.length < 18) {
    notes.push(`Name the exact move for ${focusLabel.toLowerCase()} and what students will do in response.`);
  }
  if (!timingHits) notes.push("Add a timing cue: first, next, after two seconds, or during the last five minutes.");
  if (!studentHits) notes.push("Make the student action visible: who answers, who discusses, or who tries the next step.");
  if (!actionHits) notes.push("Use an observable verb: ask, wait, show, model, check, or invite.");
  if (!notes.length) {
    notes.push("Strong reflection. This is specific, timed, and visible to an observer.");
  }

  return { score, notes, mode: "local" };
};

const askAi = async (prompt, response, focusLabel, { server = false, client = false } = {}) => {
  if (isBackendEnabled && server) {
    try {
      const result = await coachApi.voiceFeedback({
        focus: focusLabel,
        prompt,
        response,
      });
      if (Number.isFinite(Number(result?.score)) && Array.isArray(result?.notes)) {
        return {
          score: Math.round(clamp(Number(result.score), 0, 100)),
          notes: result.notes.slice(0, 3).map(String),
          mode: "gemini",
        };
      }
    } catch {
      return null;
    }
  }
  if (!client) return null;
  try {
    const result = await requestGeminiJson(
      `You are a concise classroom voice coach. The teacher is practising this focus: "${focusLabel}".
Coach prompt: "${prompt}"
Teacher response: "${response}"
Return strict JSON: {"score": number 0-100, "notes": ["two short, specific coaching notes"]}`,
      { temperature: 0.3 }
    );
    if (Number.isFinite(Number(result?.score)) && Array.isArray(result?.notes)) {
      return {
        score: Math.round(clamp(Number(result.score), 0, 100)),
        notes: result.notes.slice(0, 3).map(String),
        mode: "gemini",
      };
    }
  } catch {
    return null;
  }
  return null;
};

const VoiceCoach = ({ report }) => {
  const coaching = report.aiCoach?.coaching || [];
  const topAction =
    coaching[0] ||
    report.aiCoach?.dimensions?.find((dimension) => dimension.score !== null) || {
      label: "Student talk",
      action: "Ask one open question, wait three seconds, then invite two students to respond.",
    };
  const focusLabel = topAction.label || topAction.dimension || "student talk";
  const focusAction =
    topAction.action ||
    "Pause after key questions and invite more student thinking before you continue.";

  const prompts = useMemo(
    () => [
      `Your next-lesson focus is ${focusLabel}. ${focusAction} In one or two sentences, tell me exactly how you will do this differently.`,
      `What moment from this lesson made ${focusLabel.toLowerCase()} the right focus? Point to what you or the students actually did.`,
      `Picture the first five minutes of your next class. What exact words will you say, and what should students do after you say them?`,
    ],
    [focusAction, focusLabel]
  );

  const [promptIndex, setPromptIndex] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState("");
  const [serverAi, setServerAi] = useState(null);
  const [serverTts, setServerTts] = useState(false);
  const [serverStt, setServerStt] = useState(false);
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const recordTimerRef = useRef(null);
  const audioRef = useRef(null);
  const transcriptRef = useRef("");
  const currentPrompt = prompts[promptIndex % prompts.length];
  const aiReady = Boolean(serverAi) || aiEnabled;
  const speechRecognitionSupported =
    serverStt ||
    (typeof window !== "undefined" &&
      Boolean(window.SpeechRecognition || window.webkitSpeechRecognition));

  useEffect(() => {
    if (!isBackendEnabled) return undefined;
    let active = true;
    coachApi
      .status()
      .then((status) => {
        if (!active) return;
        setServerAi(Boolean(status?.llmEnabled));
        setServerTts(status?.voice?.tts === "sarvam");
        setServerStt(status?.voice?.stt === "sarvam");
      })
      .catch(() => {
        if (!active) return;
        setServerAi(false);
        setServerTts(false);
        setServerStt(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(
    () => () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      audioRef.current?.pause?.();
      recognitionRef.current?.stop?.();
      mediaRecorderRef.current?.stop?.();
      clearTimeout(recordTimerRef.current);
      streamRef.current?.getTracks?.().forEach((track) => track.stop());
    },
    []
  );

  const speakInBrowser = (text) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setError("Speech playback is not supported in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.96;
    utterance.pitch = 1;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const speak = async (text) => {
    setError("");
    audioRef.current?.pause?.();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (!serverTts) {
      speakInBrowser(text);
      return;
    }
    try {
      setSpeaking(true);
      const result = await coachApi.speak({ text, languageCode: "en-IN" });
      if (!result?.audio) throw new Error("No audio returned.");
      const audio = new Audio(`data:${result.mimeType || "audio/wav"};base64,${result.audio}`);
      audioRef.current = audio;
      audio.onended = () => setSpeaking(false);
      audio.onerror = () => {
        setSpeaking(false);
        speakInBrowser(text);
      };
      await audio.play();
    } catch {
      setSpeaking(false);
      speakInBrowser(text);
    }
  };

  const stopSpeaking = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    audioRef.current?.pause?.();
    audioRef.current = null;
    setSpeaking(false);
  };

  const runFeedback = useCallback(
    async (value) => {
      const text = String(value || "").trim();
      if (!text) {
        setError("Say or type a short reflection first.");
        return;
      }
      setThinking(true);
      setError("");
      const aiResult = await askAi(currentPrompt, text, focusLabel, {
        server: Boolean(serverAi),
        client: aiEnabled,
      });
      setFeedback(aiResult || localFeedback(text, focusLabel));
      setThinking(false);
    },
    [currentPrompt, focusLabel, serverAi]
  );

  const startBrowserRecognition = () => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setError("Voice input is not available in this browser. Chrome or Edge works best; you can type below.");
      return;
    }
    recognitionRef.current?.stop?.();
    let collected = "";

    const recognition = new Recognition();
    recognition.lang = "en-IN";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      let finalText = "";
      let interimText = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const text = result[0]?.transcript || "";
        if (result.isFinal) finalText += text;
        else interimText += text;
      }
      if (finalText) collected = `${collected} ${finalText}`.trim();
      const preview = `${collected} ${interimText}`.trim();
      setTranscript(collected || preview);
      setInterim(interimText);
    };
    recognition.onerror = (event) => {
      if (event.error !== "no-speech" && event.error !== "aborted") {
        setError(`Microphone error: ${event.error}. You can type your reflection below.`);
      }
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
      setInterim("");
      if (collected.trim()) runFeedback(collected);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setError("Could not start the microphone. Check browser permissions and try again.");
    }
  };

  const startSarvamRecording = async () => {
    if (typeof window === "undefined" || !window.MediaRecorder || !navigator.mediaDevices) {
      setError("Recording is not supported in this browser. Type your reflection instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const preferred = "audio/webm;codecs=opus";
      const recorder = new MediaRecorder(
        stream,
        MediaRecorder.isTypeSupported(preferred) ? { mimeType: preferred } : undefined
      );
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data?.size) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        setError("Recording failed. Check microphone permissions and try again.");
        setListening(false);
      };
      recorder.onstop = async () => {
        clearTimeout(recordTimerRef.current);
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        setListening(false);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (!blob.size) {
          setError("No audio was captured. Try again and speak a little longer.");
          return;
        }
        setTranscribing(true);
        setError("");
        try {
          const audio = await blobToBase64(blob);
          const result = await coachApi.transcribe({ audio, mimeType: blob.type });
          const text = String(result?.transcript || "").trim();
          if (!text) throw new Error("No speech was detected.");
          setTranscript(text);
          await runFeedback(text);
        } catch (recordError) {
          setError(`Sarvam transcription failed: ${recordError.message}. You can type instead.`);
        } finally {
          setTranscribing(false);
        }
      };
      recorder.start();
      setListening(true);
      clearTimeout(recordTimerRef.current);
      recordTimerRef.current = setTimeout(() => {
        if (mediaRecorderRef.current?.state === "recording") {
          mediaRecorderRef.current.stop();
        }
      }, 29000);
    } catch {
      setError("Could not access the microphone. Check browser permissions and try again.");
      setListening(false);
    }
  };

  const startListening = () => {
    setTranscript("");
    setInterim("");
    setFeedback(null);
    setError("");
    if (serverStt) {
      startSarvamRecording();
      return;
    }
    startBrowserRecognition();
  };

  const stopListening = () => {
    recognitionRef.current?.stop?.();
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    }
    setListening(false);
  };

  const nextPrompt = () => {
    stopSpeaking();
    stopListening();
    setPromptIndex((value) => value + 1);
    setTranscript("");
    setInterim("");
    setFeedback(null);
    setError("");
  };

  return (
    <section className="card mt-6 overflow-hidden border-teal-200 dark:border-teal-500/30">
      <div className="border-b border-teal-100 bg-gradient-to-r from-teal-50 via-white to-sky-50 p-6 dark:border-teal-500/20 dark:from-teal-500/10 dark:via-slate-950 dark:to-sky-500/10">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Headphones className="h-5 w-5 text-teal-600 dark:text-teal-300" /> Voice coach
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Rehearse your next move out loud. The coach speaks a prompt, listens to your answer, and
              checks whether it is specific, timed, and observable.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusPill tone="teal">
              <Mic className="h-3.5 w-3.5" /> {serverTts ? "Sarvam voice + STT" : "Browser speech"}
            </StatusPill>
            <StatusPill tone={aiReady ? "teal" : "amber"}>
              <Sparkles className="h-3.5 w-3.5" /> {aiReady ? "Gemini feedback" : "Local feedback"}
            </StatusPill>
          </div>
        </div>
      </div>

      <div className="grid gap-6 p-6 lg:grid-cols-[1fr,280px]">
        <div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                Focus · {focusLabel}
              </p>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Prompt {(promptIndex % prompts.length) + 1} of {prompts.length}
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200">{currentPrompt}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => speak(currentPrompt)} className="btn btn-primary py-2">
                <Volume2 className="h-4 w-4" /> Hear prompt
              </button>
              {speaking ? (
                <button type="button" onClick={stopSpeaking} className="btn btn-secondary py-2">
                  <Square className="h-4 w-4" /> Stop voice
                </button>
              ) : null}
              <button type="button" onClick={nextPrompt} className="btn btn-ghost py-2">
                <RefreshCw className="h-4 w-4" /> Next prompt
              </button>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="voice-reflection" className="label mb-0">
                Your reflection
              </label>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {transcript.trim().split(/\s+/).filter(Boolean).length} words
              </span>
            </div>
            <textarea
              id="voice-reflection"
              value={interim ? `${transcript} ${interim}`.trim() : transcript}
              onChange={(event) => {
                setTranscript(event.target.value);
                setInterim("");
                setFeedback(null);
              }}
              placeholder="Tap the microphone and answer out loud, or type your reflection here."
              className="textarea mt-2 h-28"
            />
            {error ? (
              <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                {error}
              </p>
            ) : null}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {serverStt
                  ? "Sarvam STT records up to 30 seconds. You can also type."
                  : speechRecognitionSupported
                    ? "Browser microphone input. You can also type."
                    : "Voice input is unavailable here. Type your reflection instead."}
              </p>
              <div className="flex flex-wrap gap-2">
                {listening ? (
                  <button type="button" onClick={stopListening} className="btn btn-danger py-2">
                    <Square className="h-4 w-4" /> Stop listening
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startListening}
                    disabled={!speechRecognitionSupported || transcribing}
                    className={cn(
                      "btn btn-primary py-2",
                      (!speechRecognitionSupported || transcribing) && "opacity-50"
                    )}
                  >
                    <Mic className="h-4 w-4" /> {transcribing ? "Transcribing…" : "Speak answer"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => runFeedback(transcript)}
                  disabled={thinking || transcribing || !transcript.trim()}
                  className="btn btn-secondary py-2"
                >
                  {thinking ? "Checking…" : "Check my answer"}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Coach read
          </p>
          {feedback ? (
            <>
              <div className="mt-4 flex justify-center">
                <ScoreRing
                  value={feedback.score}
                  max={100}
                  size={132}
                  stroke={8}
                  tone="stroke-teal-500 dark:stroke-teal-300"
                  label="Specificity"
                />
              </div>
              <ul className="mt-4 space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {feedback.notes.map((note) => (
                  <li key={note} className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-900/70">
                    {note}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {feedback.mode === "gemini"
                  ? "Gemini coaching feedback."
                  : "Local coaching rubric. Add a Gemini key for richer feedback."}
              </p>
            </>
          ) : (
            <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs leading-relaxed text-slate-500 dark:border-slate-700 dark:text-slate-400">
              Your answer will be scored on specificity, timing, and what students will actually do.
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default VoiceCoach;
