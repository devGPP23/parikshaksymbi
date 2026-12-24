import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock3,
  FileAudio,
  Gauge,
  Mic2,
  RefreshCw,
  Server,
  Sparkles,
  Timer,
  UploadCloud,
  Volume2,
  Waves,
  Zap,
} from "lucide-react";
import Navbar, { AppFooter } from "./layout/Navbar";
import { fetchAiStatus, generateAudioReport } from "../services/ai";
import { prepareAudioForUpload } from "../lib/audioExtract";
import { formatBytes, formatClock } from "../lib/format";
import {
  EmptyState,
  MetricCard,
  PageHeader,
  ProgressBar,
  ScoreRing,
  Spinner,
  StatusPill,
  cn,
} from "./ui/Primitives";

const SERVER_URL = (import.meta.env.VITE_AUDIO_SERVER_URL || "").trim();
const SEGMENT_SECONDS = 30;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const estimatePitchFromChunk = (chunk, sampleRate) => {
  let crossings = 0;
  for (let index = 1; index < chunk.length; index += 1) {
    if ((chunk[index - 1] < 0 && chunk[index] >= 0) || (chunk[index - 1] >= 0 && chunk[index] < 0)) {
      crossings += 1;
    }
  }
  const pitch = (crossings * sampleRate) / (2 * chunk.length);
  if (pitch < 60 || pitch > 500) return null;
  return pitch;
};

const classifySegment = (rms, avgRms, pitch, avgPitch) => {
  const energy = avgRms ? rms / avgRms : 1;
  const pitchRatio = avgPitch ? pitch / avgPitch : 1;
  if (energy > 1.55) return { emotion: "High energy", confidence: clamp(energy / 2, 0.35, 0.98) };
  if (energy < 0.55) return { emotion: "Quiet", confidence: clamp(1 - energy, 0.35, 0.95) };
  if (pitchRatio > 1.12) return { emotion: "Dynamic", confidence: clamp(pitchRatio / 1.5, 0.4, 0.95) };
  if (pitchRatio < 0.9) return { emotion: "Steady", confidence: clamp(1.4 - pitchRatio, 0.4, 0.9) };
  return { emotion: "Even", confidence: clamp(0.55 + Math.abs(1 - energy) * 0.2, 0.45, 0.9) };
};

const buildPauseInventory = (data, sampleRate) => {
  const frameSeconds = 0.1;
  const frameSize = Math.max(1, Math.floor(sampleRate * frameSeconds));
  const frames = [];
  let totalSquares = 0;
  let sampleCount = 0;

  for (let start = 0; start < data.length; start += frameSize) {
    const end = Math.min(start + frameSize, data.length);
    let sum = 0;
    for (let index = start; index < end; index += 1) {
      sum += data[index] * data[index];
    }
    const rms = Math.sqrt(sum / Math.max(1, end - start));
    totalSquares += sum;
    sampleCount += end - start;
    frames.push({ start: start / sampleRate, end: end / sampleRate, rms });
  }

  const avgRms = Math.sqrt(totalSquares / Math.max(1, sampleCount));
  const threshold = Math.max(0.008, avgRms * 0.38);
  const pauses = [];
  let silenceStart = null;
  let speechSeconds = 0;
  let silenceSeconds = 0;

  frames.forEach((frame) => {
    if (frame.rms < threshold) {
      silenceSeconds += frame.end - frame.start;
      if (silenceStart === null) silenceStart = frame.start;
    } else {
      speechSeconds += frame.end - frame.start;
      if (silenceStart !== null) {
        const duration = frame.start - silenceStart;
        if (duration >= 0.5) {
          pauses.push({ start: silenceStart, end: frame.start, duration });
        }
        silenceStart = null;
      }
    }
  });

  if (silenceStart !== null) {
    const end = frames.length ? frames[frames.length - 1].end : 0;
    const duration = end - silenceStart;
    if (duration >= 0.5) pauses.push({ start: silenceStart, end, duration });
  }

  const longest = pauses.reduce((max, pause) => Math.max(max, pause.duration), 0);
  const average = pauses.length
    ? pauses.reduce((sum, pause) => sum + pause.duration, 0) / pauses.length
    : 0;

  return {
    avgRms,
    threshold,
    speechSeconds,
    silenceSeconds,
    speechRatio: speechSeconds + silenceSeconds > 0
      ? speechSeconds / (speechSeconds + silenceSeconds)
      : 0,
    pauses,
    pauseCount: pauses.length,
    longestPause: longest,
    averagePause: average,
    pausesOver1s: pauses.filter((pause) => pause.duration >= 1).length,
    pausesOver3s: pauses.filter((pause) => pause.duration >= 3).length,
  };
};

const buildWaveformPeaks = (data, bars = 480) => {
  const block = Math.max(1, Math.floor(data.length / bars));
  return Array.from({ length: bars }).map((_, barIndex) => {
    let peak = 0;
    const start = barIndex * block;
    const end = Math.min(start + block, data.length);
    for (let index = start; index < end; index += 1) {
      peak = Math.max(peak, Math.abs(data[index]));
    }
    return peak;
  });
};

const drawWaveform = (canvas, waveform) => {
  if (!canvas || !waveform) return;
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth || 600;
  const height = canvas.clientHeight || 128;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const context = canvas.getContext("2d");
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, width, height);

  const duration = Math.max(0.1, waveform.duration);
  waveform.pauses.forEach((pause) => {
    const x = (pause.start / duration) * width;
    const pauseWidth = Math.max(1, ((pause.end - pause.start) / duration) * width);
    context.fillStyle = "rgba(244, 63, 94, 0.12)";
    context.fillRect(x, 0, pauseWidth, height);
  });

  const barWidth = width / waveform.peaks.length;
  waveform.peaks.forEach((peak, index) => {
    const barHeight = Math.max(1.5, Math.min(1, peak * 2.2) * height * 0.86);
    context.fillStyle = "rgba(20, 184, 166, 0.75)";
    context.fillRect(
      index * barWidth,
      (height - barHeight) / 2,
      Math.max(1, barWidth * 0.72),
      barHeight
    );
  });

  context.fillStyle = "rgba(148, 163, 184, 0.35)";
  context.fillRect(0, height / 2, width, 1);
};

const runServerAnalysis = async (file, onChunk) => {
  if (!SERVER_URL) return [];
  const endpoint = `${SERVER_URL.replace(/\/$/, "")}/analyze`;
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(endpoint, { method: "POST", body: formData });
  if (!response.ok || !response.body) throw new Error(`Server responded with ${response.status}`);

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  const chunks = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    lines.forEach((line) => {
      if (!line.trim()) return;
      try {
        const chunk = JSON.parse(line);
        const mapped = {
          start: chunk.start,
          end: chunk.end,
          emotion:
            chunk.emotions?.valence >= 0.5 && chunk.emotions?.arousal >= 0.5
              ? "Happy"
              : chunk.emotions?.arousal >= 0.6
                ? "Energetic"
                : "Calm",
          confidence: clamp((chunk.emotions?.arousal || 0) + (chunk.emotions?.valence || 0), 0, 1),
          speaker: "Teacher",
          content: "Server-side acoustic segment.",
          disturbances: (chunk.classroom_events || [])
            .flatMap((event) => event.events || [])
            .filter((event) => event.score > 0.2)
            .map((event) => event.label),
        };
        chunks.push(mapped);
        onChunk?.(mapped, chunks);
      } catch {
        /* ignore partial lines */
      }
    });
  }

  return chunks;
};

const Audio = ({ userRole }) => {
  const inputRef = useRef(null);
  const location = useLocation();
  const incomingFile = location.state?.file || null;
  const [file, setFile] = useState(incomingFile);
  const [audioUrl, setAudioUrl] = useState(() =>
    incomingFile ? URL.createObjectURL(incomingFile) : ""
  );
  const [status, setStatus] = useState("idle");
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState([]);
  const [signal, setSignal] = useState(null);
  const [audioStats, setAudioStats] = useState(null);
  const [waveform, setWaveform] = useState(null);
  const [coachingCues, setCoachingCues] = useState([]);
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [serverAi, setServerAi] = useState(false);
  const waveformRef = useRef(null);

  useEffect(() => {
    let active = true;
    fetchAiStatus().then((info) => {
      if (active) setServerAi(Boolean(info?.llmEnabled));
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    drawWaveform(waveformRef.current, waveform);
  }, [waveform]);

  useEffect(
    () => () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    },
    [audioUrl]
  );

  const addLog = (message) => {
    setLogs((prev) => [
      ...prev,
      `${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · ${message}`,
    ]);
  };

  const pickFile = (selected) => {
    if (!selected) return;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setFile(selected);
    setAudioUrl(URL.createObjectURL(selected));
    setStatus("idle");
    setProgress(0);
    setLogs([]);
    setSignal(null);
    setAudioStats(null);
    setWaveform(null);
    setCoachingCues([]);
    setReport(null);
    setError("");
  };

  const handleFileChange = (event) => pickFile(event.target.files?.[0]);

  const handleDrop = (event) => {
    event.preventDefault();
    pickFile(event.dataTransfer.files?.[0]);
  };

  const analyze = async () => {
    if (!file) return;
    setStatus("processing");
    setProgress(5);
    setLogs([]);
    setError("");
    setSignal(null);
    setAudioStats(null);
    setWaveform(null);
    setCoachingCues([]);
    setReport(null);

    let audioContext = null;
    try {
      addLog("Decoding audio locally…");
      const arrayBuffer = await file.arrayBuffer();
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      audioContext = new AudioContextClass();
      const audioBuffer = await audioContext.decodeAudioData(arrayBuffer.slice(0));
      const duration = audioBuffer.duration;
      const data = audioBuffer.getChannelData(0);
      const sampleRate = audioBuffer.sampleRate;
      addLog(`Audio decoded: ${formatClock(duration)} at ${Math.round(sampleRate / 1000)} kHz.`);
      setProgress(18);

      const pauseInventory = buildPauseInventory(data, sampleRate);
      const peaks = buildWaveformPeaks(data);
      setWaveform({ peaks, duration, pauses: pauseInventory.pauses });
      setAudioStats(pauseInventory);
      addLog(
        `Speech/silence profile: ${Math.round(pauseInventory.speechRatio * 100)}% speech, ${pauseInventory.pauseCount} pauses, longest ${pauseInventory.longestPause.toFixed(1)}s.`
      );

      const segmentSamples = Math.floor(SEGMENT_SECONDS * sampleRate);
      const buckets = [];
      for (let startSample = 0; startSample < data.length; startSample += segmentSamples) {
        const endSample = Math.min(startSample + segmentSamples, data.length);
        let sumSquares = 0;
        let pitchSum = 0;
        let pitchCount = 0;
        let samples = 0;

        for (let pos = startSample; pos < endSample; pos += 8192) {
          const chunk = data.subarray(pos, Math.min(pos + 2048, endSample));
          if (chunk.length < 512) continue;
          for (let index = 0; index < chunk.length; index += 1) {
            sumSquares += chunk[index] * chunk[index];
          }
          samples += chunk.length;
          const pitch = estimatePitchFromChunk(chunk, sampleRate);
          if (pitch) {
            pitchSum += pitch;
            pitchCount += 1;
          }
        }

        const rms = Math.sqrt(sumSquares / Math.max(1, samples));
        buckets.push({
          start: startSample / sampleRate,
          end: endSample / sampleRate,
          rms,
          pitch: pitchCount ? pitchSum / pitchCount : 0,
        });
      }

      const avgRms =
        buckets.reduce((sum, bucket) => sum + bucket.rms, 0) / Math.max(1, buckets.length);
      const pitched = buckets.filter((bucket) => bucket.pitch > 0);
      const avgPitch = pitched.length
        ? pitched.reduce((sum, bucket) => sum + bucket.pitch, 0) / pitched.length
        : 0;
      const estimatedPace = Math.round(clamp(104 + (avgPitch - 150) * 0.22, 85, 172));

      const localTimeline = buckets.map((bucket) => {
        const classification = classifySegment(bucket.rms, avgRms, bucket.pitch, avgPitch);
        return {
          start: bucket.start,
          end: bucket.end,
          emotion: classification.emotion,
          confidence: classification.confidence,
          speaker: "Teacher",
          content: "Teacher-led explanation and classroom interaction.",
        };
      });

      const localDisturbances = buckets
        .filter((bucket) => bucket.rms > avgRms * 1.8)
        .map((bucket, index) => ({
          start: Math.round(bucket.start),
          end: Math.round(bucket.end),
          type: index % 2 ? "Loud noise" : "Volume spike",
        }));

      const localCues = [];
      if (pauseInventory.speechRatio > 0.9) {
        localCues.push({
          title: "Speech fills most of the recording",
          detail: `${Math.round(pauseInventory.speechRatio * 100)}% of the audio contains speech. Add a pair-share or think-pair-share so students have thinking time.`,
        });
      }
      if (pauseInventory.longestPause < 3) {
        localCues.push({
          title: "No long thinking pauses found",
          detail: `Longest pause was ${pauseInventory.longestPause.toFixed(1)}s. Aim for 3–5 seconds after key questions.`,
        });
      }
      if (pauseInventory.pausesOver3s < 2) {
        localCues.push({
          title: "Few 3-second pauses",
          detail: `${pauseInventory.pausesOver3s} pause(s) reached 3 seconds. Practice counting silently to three after each question.`,
        });
      }
      if (estimatedPace > 160) {
        localCues.push({
          title: "Pace may be too fast",
          detail: `Estimated pace is ${estimatedPace} bpm. Slow down around new concepts and check understanding.`,
        });
      } else if (estimatedPace < 90) {
        localCues.push({
          title: "Pace may be too slow",
          detail: `Estimated pace is ${estimatedPace} bpm. Use a tighter explanation-practice rhythm.`,
        });
      }
      if (localDisturbances.length) {
        localCues.push({
          title: "Noise spikes detected",
          detail: `${localDisturbances.length} loud segment(s) found. Move the recorder closer or reduce background noise.`,
        });
      }
      if (!localCues.length) {
        localCues.push({
          title: "Balanced pause profile",
          detail: "Speech and pauses look balanced. Keep checking for understanding after each key idea.",
        });
      }
      setCoachingCues(localCues);

      addLog(
        `Signal profile ready: ${Math.round(avgPitch)} Hz approximate pitch, ${estimatedPace} bpm estimated pace.`
      );
      setSignal({
        duration,
        avgPitch,
        estimatedPace,
        avgRms,
        buckets: buckets.length,
        pauses: pauseInventory.pauseCount,
      });
      setProgress(52);

      let finalTimeline = localTimeline;
      let finalDisturbances = localDisturbances;

      if (SERVER_URL) {
        try {
          addLog("Streaming optional backend analysis…");
          const serverChunks = await runServerAnalysis(file);
          if (serverChunks.length) {
            finalTimeline = serverChunks;
            finalDisturbances = serverChunks.flatMap((chunk) =>
              (chunk.disturbances || []).map((type) => ({
                start: Math.round(chunk.start),
                end: Math.round(chunk.end),
                type,
              }))
            );
            addLog(`Backend returned ${serverChunks.length} segments.`);
          }
        } catch (backendError) {
          addLog(`Backend unavailable (${backendError.message}). Using local analysis.`);
        }
      }

      setProgress(72);
      addLog("Generating pedagogical report…");
      const { audioFile } = await prepareAudioForUpload(file);
      const analysis = await generateAudioReport({
        file: audioFile || file,
        duration,
        signalMetrics: {
          avgPitch,
          estimatedPace,
          speechRatio: pauseInventory.speechRatio,
          pauses: pauseInventory.pauseCount,
        },
        transcript: "",
        timeline: finalTimeline,
      });

      const reportTimeline = Array.isArray(analysis?.timeline) && analysis.timeline.length
        ? analysis.timeline
        : finalTimeline;

      setReport({ ...analysis, timeline: reportTimeline, disturbances: finalDisturbances });
      setProgress(100);
      setStatus("success");
      addLog(
        analysis?.demo
          ? "Local coaching summary generated."
          : "AI audio interpretation received from Gemini."
      );
    } catch (err) {
      console.error(err);
      setError(
        err?.message?.includes("decode")
          ? "This file could not be decoded. Try an MP3, WAV or M4A recording."
          : err?.message || "Analysis failed. Please try another file."
      );
      setStatus("error");
      setProgress(0);
      addLog("Analysis failed.");
    } finally {
      audioContext?.close?.().catch(() => {});
    }
  };

  const disturbanceCount = report?.disturbances?.length || 0;
  const signalScores = useMemo(() => {
    if (!signal || !audioStats) return [];
    const paceScore = clamp(10 - Math.abs(Number(signal.estimatedPace) - 120) / 12, 1, 10);
    const pauseScore = clamp(
      4 + audioStats.pausesOver3s * 1.2 + Math.min(4, audioStats.longestPause) * 0.8,
      1,
      10
    );
    const noiseScore = clamp(10 - disturbanceCount * 1.5, 1, 10);
    return [
      {
        label: "Pace control",
        value: Number(paceScore.toFixed(1)),
        icon: Gauge,
        hint: `${Math.round(signal.estimatedPace)} bpm estimated`,
      },
      {
        label: "Pause control",
        value: Number(pauseScore.toFixed(1)),
        icon: Timer,
        hint: `${audioStats.pausesOver3s} pause(s) ≥ 3s`,
      },
      {
        label: "Noise control",
        value: Number(noiseScore.toFixed(1)),
        icon: Volume2,
        hint: `${disturbanceCount} disturbance segment(s)`,
      },
    ];
  }, [signal, audioStats, disturbanceCount]);

  return (
    <div className="page page-glow">
      <Navbar userRole={userRole} />
      <main className="container-page pb-16">
        <PageHeader
          eyebrow="Audio analysis"
          title="Check voice, pace and pauses"
          description="A quick local signal check for speech/silence balance, pause inventory, pace and noise. For evidence-linked multimodal coaching, create a full lesson report."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone="slate">Local signal check</StatusPill>
              <StatusPill tone={serverAi ? "teal" : "amber"}>
                <Sparkles className="h-3.5 w-3.5" />{" "}
                {serverAi ? "Gemini AI ready" : "Local analysis mode"}
              </StatusPill>
              {SERVER_URL ? (
                <StatusPill tone="sky">
                  <Server className="h-3.5 w-3.5" /> Backend configured
                </StatusPill>
              ) : null}
            </div>
          }
        />

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div
              onDragOver={(event) => event.preventDefault()}
              onDrop={handleDrop}
              onClick={() => inputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") inputRef.current?.click();
              }}
              className={cn(
                "card flex cursor-pointer flex-col items-center justify-center border-2 border-dashed px-6 py-14 text-center transition",
                file
                  ? "border-teal-400 bg-teal-50/40 dark:border-teal-500/40 dark:bg-teal-500/5"
                  : "hover:border-teal-300 hover:bg-slate-50 dark:hover:border-teal-500/40 dark:hover:bg-slate-900/60"
              )}
            >
              <input
                ref={inputRef}
                type="file"
                accept="audio/*,video/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="rounded-2xl bg-teal-50 p-3 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300">
                {file ? <FileAudio className="h-7 w-7" /> : <UploadCloud className="h-7 w-7" />}
              </div>
              <p className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                {file ? file.name : "Drop an audio or video recording"}
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {file ? formatBytes(file.size) : "MP3, WAV, M4A, MP4 — click to browse"}
              </p>
              {audioUrl ? (
                <audio
                  src={audioUrl}
                  controls
                  onClick={(event) => event.stopPropagation()}
                  className="mt-5 w-full max-w-sm"
                />
              ) : null}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={analyze}
                disabled={!file || status === "processing"}
                className="btn btn-primary px-6"
              >
                {status === "processing" ? <Spinner /> : <Zap className="h-4 w-4" />}
                {status === "processing" ? "Analysing…" : "Analyse recording"}
              </button>
              {file ? (
                <button
                  type="button"
                  onClick={() => {
                    setFile(null);
                    setAudioUrl("");
                    setStatus("idle");
                    setReport(null);
                    setSignal(null);
                    setAudioStats(null);
                    setWaveform(null);
                    setCoachingCues([]);
                    setLogs([]);
                    setProgress(0);
                  }}
                  className="btn btn-ghost"
                >
                  <RefreshCw className="h-4 w-4" /> Clear
                </button>
              ) : null}
            </div>

            {status === "processing" || logs.length ? (
              <div className="card p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Processing log
                  </p>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {progress}%
                  </span>
                </div>
                <ProgressBar value={progress} className="mt-2" />
                <div className="mt-4 max-h-40 space-y-1 overflow-y-auto rounded-xl bg-slate-950 p-3 font-mono text-xs text-emerald-300">
                  {logs.map((log, index) => (
                    <p key={`${log}-${index}`}>{log}</p>
                  ))}
                  {status === "processing" ? (
                    <p className="flex items-center gap-2 text-emerald-400">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" /> Working…
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {error ? (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {error}
              </p>
            ) : null}
          </div>

          <div className="space-y-6">
            <div className="card p-6">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Waves className="h-4 w-4 text-sky-600 dark:text-sky-400" /> What we measure
              </h2>
              <ul className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-400">
                {[
                  "Speech vs silence ratio",
                  "Pause inventory: 0.5s, 1s, 3s+",
                  "Approximate pitch and speaking pace",
                  "Noise spikes and disturbance segments",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-300" />
                    {item}
                  </li>
                ))}
              </ul>
              <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                Signal metrics are measured locally in your browser without punitive emotion scoring.
                Sign in to combine local acoustics with Gemini classroom interaction analysis.
              </p>
            </div>

            {signal ? (
              <div className="card p-6">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Gauge className="h-4 w-4 text-violet-600 dark:text-violet-400" /> Signal snapshot
                </h2>
                <div className="mt-4 space-y-4">
                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <span>Approx. pitch</span>
                      <span className="text-slate-800 dark:text-slate-200">
                        {Math.round(signal.avgPitch)} Hz
                      </span>
                    </div>
                    <ProgressBar value={clamp(signal.avgPitch / 4, 0, 100)} tone="violet" />
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <span>Estimated pace</span>
                      <span className="text-slate-800 dark:text-slate-200">
                        {Math.round(signal.estimatedPace)} bpm
                      </span>
                    </div>
                    <ProgressBar value={clamp((signal.estimatedPace - 60) / 1.4, 0, 100)} tone="sky" />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Duration</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {formatClock(signal.duration)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Segments analysed</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {signal.buckets}
                    </span>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {waveform && audioStats ? (
          <div className="mt-6 space-y-6">
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="card p-6 lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                      <Waves className="h-4 w-4 text-teal-600 dark:text-teal-300" /> Voice waveform
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Rose bands are pauses of 0.5 seconds or longer.
                    </p>
                  </div>
                  <StatusPill tone="teal">Local signal</StatusPill>
                </div>
                <canvas ref={waveformRef} className="mt-4 h-32 w-full" />
              </div>

              <div className="card p-6">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Timer className="h-4 w-4 text-violet-600 dark:text-violet-400" /> Pause inventory
                </h2>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {[
                    ["Pauses", audioStats.pauseCount],
                    ["Longest", `${audioStats.longestPause.toFixed(1)}s`],
                    ["3s+ pauses", audioStats.pausesOver3s],
                    ["Average", `${audioStats.averagePause.toFixed(1)}s`],
                  ].map(([label, value]) => (
                    <div key={label} className="card-muted p-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {label}
                      </p>
                      <p className="mt-1 text-lg font-black text-slate-900 dark:text-white">{value}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4">
                  <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <span>Speech</span>
                    <span>{Math.round(audioStats.speechRatio * 100)}%</span>
                  </div>
                  <ProgressBar value={audioStats.speechRatio * 100} tone="teal" />
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Silence</span>
                    <span>{Math.round((1 - audioStats.speechRatio) * 100)}%</span>
                  </div>
                  <p className="mt-3 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                    Pauses are detected from local silence thresholds, not yet aligned to individual questions.
                  </p>
                </div>
              </div>
            </div>

            <div className="card p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Sparkles className="h-4 w-4 text-amber-500" /> Local coaching cues
                </h2>
                <StatusPill tone="amber">Measured from pause profile</StatusPill>
              </div>
              <div className="mt-4 grid gap-3 lg:grid-cols-3">
                {coachingCues.map((cue) => (
                  <div key={cue.title} className="card-muted p-4">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{cue.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {cue.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {status === "success" && report ? (
          <div className="mt-8 space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard
                label="Duration"
                value={formatClock(signal?.duration || 0)}
                hint="Analysed recording"
                tone="teal"
              />
              <MetricCard
                label="Avg. pitch"
                value={Math.round(signal?.avgPitch || 0)}
                suffix=" Hz"
                hint="Approximate vocal pitch"
                tone="violet"
              />
              <MetricCard
                label="Pace"
                value={Math.round(signal?.estimatedPace || 0)}
                suffix=" bpm"
                hint="Estimated speaking pace"
                tone="sky"
              />
              <MetricCard
                label="Disturbances"
                value={disturbanceCount}
                hint={disturbanceCount ? "Noise spikes detected" : "No major noise detected"}
                tone={disturbanceCount ? "amber" : "emerald"}
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="card p-6 lg:col-span-2">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Activity className="h-4 w-4 text-rose-500" /> Energy &amp; delivery timeline
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    <StatusPill tone="slate">Heuristic tone labels</StatusPill>
                    <StatusPill tone={report.demo ? "amber" : "teal"}>
                      {report.demo ? "Demo report" : "AI report"}
                    </StatusPill>
                  </div>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {report.timeline.slice(0, 18).map((segment, index) => (
                    <div
                      key={`${segment.start}-${index}`}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <p className="flex items-center gap-1 font-mono text-[11px] font-bold text-slate-400">
                        <Clock3 className="h-3 w-3" /> {formatClock(segment.start)} –{" "}
                        {formatClock(segment.end)}
                      </p>
                      <p className="mt-1 text-sm font-bold capitalize text-slate-900 dark:text-white">
                        {segment.emotion}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {segment.speaker || "Teacher"} · intensity{" "}
                        {Math.round((Number(segment.confidence) || 0) * 100)}%
                      </p>
                    </div>
                  ))}
                </div>
                {report.timeline.length === 0 ? (
                  <EmptyState icon={Activity} title="No timeline segments" />
                ) : null}
              </div>

              <div className="card p-6">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Volume2 className="h-4 w-4 text-amber-500" /> Disturbances
                </h2>
                <div className="mt-4 space-y-2">
                  {report.disturbances?.length ? (
                    report.disturbances.slice(0, 8).map((disturbance, index) => (
                      <div
                        key={`${disturbance.start}-${index}`}
                        className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs dark:border-amber-500/30 dark:bg-amber-500/10"
                      >
                        <span className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5" /> {disturbance.type}
                        </span>
                        <span className="font-mono text-amber-700 dark:text-amber-300">
                          {formatClock(disturbance.start)} – {formatClock(disturbance.end)}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-3 text-xs font-semibold text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-300">
                      No significant noise or interruptions detected.
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              {signalScores.map((score) => (
                <div key={score.label} className="card flex flex-col items-center p-6 text-center">
                  <div className="rounded-xl bg-slate-100 p-3 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <score.icon className="h-5 w-5" />
                  </div>
                  <p className="mt-3 text-sm font-bold text-slate-900 dark:text-white">{score.label}</p>
                  <ScoreRing
                    value={Number(score.value) || 0}
                    max={10}
                    size={112}
                    tone="stroke-teal-500 dark:stroke-teal-300"
                  />
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{score.hint}</p>
                </div>
              ))}
            </div>
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              These are signal-control scores only. Teacher clarity and student engagement need a transcript
              with speaker diarization.
            </p>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="card p-6">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Mic2 className="h-4 w-4 text-sky-600 dark:text-sky-400" /> Interaction summary
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {report.summary || report.interaction_summary || "No summary generated."}
                </p>
              </div>
              <div className="card p-6">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Sparkles className="h-4 w-4 text-teal-600 dark:text-teal-300" /> Coaching feedback
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {report.feedback || "No feedback generated."}
                </p>
              </div>
            </div>
          </div>
        ) : null}

        <div className="card mt-8 flex flex-col gap-4 border-teal-200 p-6 sm:flex-row sm:items-center sm:justify-between dark:border-teal-500/30">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Sparkles className="h-4 w-4 text-teal-600 dark:text-teal-300" /> Want evidence-linked coaching?
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
              Audio Analysis is a quick signal check. Upload the lesson in the full analyser to get transcript
              evidence, visual events, one weekly goal and follow-up comparison in a single workspace.
            </p>
          </div>
          <Link to="/textanalysis" className="btn btn-primary shrink-0">
            Create full lesson report
          </Link>
        </div>
      </main>
      <AppFooter />
    </div>
  );
};

export default Audio;

