import { useEffect, useRef } from "react";
import {
  AlertTriangle,
  Gauge,
  Sparkles,
  Timer,
  Volume2,
  Waves,
} from "lucide-react";
import { formatClock } from "../lib/format";
import { ProgressBar, StatusPill } from "./ui/Primitives";

const drawWaveform = (canvas, waveform) => {
  if (!canvas || !waveform?.peaks?.length) return;
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth || 600;
  const height = canvas.clientHeight || 112;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, width, height);

  const duration = Math.max(0.1, Number(waveform.duration) || 1);
  (waveform.pauses || []).forEach((pause) => {
    const x = (pause.start / duration) * width;
    const pauseWidth = Math.max(1.5, ((pause.end - pause.start) / duration) * width);
    context.fillStyle = "rgba(244, 63, 94, 0.14)";
    context.fillRect(x, 0, pauseWidth, height);
  });

  const barWidth = width / waveform.peaks.length;
  waveform.peaks.forEach((peak, index) => {
    const barHeight = Math.max(1.5, Math.min(1, peak * 2.2) * height * 0.86);
    context.fillStyle = "rgba(20, 184, 166, 0.78)";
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

const AudioSignalPanel = ({ acousticProfile, compact = false }) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!acousticProfile?.waveform) return;
    drawWaveform(canvasRef.current, acousticProfile.waveform);
    const onResize = () => drawWaveform(canvasRef.current, acousticProfile.waveform);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [acousticProfile]);

  if (!acousticProfile) return null;

  const pauseInventory = acousticProfile.pauseInventory || {};
  const disturbances = acousticProfile.disturbances || [];
  const cues = acousticProfile.coachingCues || [];
  const scores = acousticProfile.signalScores || {};
  const speechPct = Math.round((pauseInventory.speechRatio || 0) * 100);

  return (
    <div className="space-y-4">
      <div className={compact ? "grid gap-4 lg:grid-cols-3" : "grid gap-5 lg:grid-cols-3"}>
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 lg:col-span-2 dark:border-slate-800 dark:bg-slate-950/50">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                <Waves className="h-4 w-4 text-teal-600 dark:text-teal-300" /> Voice waveform &amp; pauses
              </h4>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Rose bands mark pauses of 0.5 seconds or longer · {formatClock(acousticProfile.duration || 0)}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <StatusPill tone="teal">{Math.round(acousticProfile.avgPitch || 0)} Hz pitch</StatusPill>
              <StatusPill tone="sky">{Math.round(acousticProfile.estimatedPace || 0)} bpm pace</StatusPill>
            </div>
          </div>
          <canvas ref={canvasRef} className="mt-3 h-28 w-full" />
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[
              { label: "Pace control", value: scores.pace, icon: Gauge },
              { label: "Pause control", value: scores.pause, icon: Timer },
              { label: "Noise control", value: scores.noise, icon: Volume2 },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-center dark:border-slate-800 dark:bg-slate-900"
              >
                <p className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <item.icon className="h-3 w-3 text-teal-600 dark:text-teal-300" />
                  {item.label}
                </p>
                <p className="mt-0.5 text-base font-black text-slate-900 dark:text-white">
                  {item.value ?? "—"}
                  <span className="text-[11px] font-medium text-slate-400">/10</span>
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
          <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            <Timer className="h-4 w-4 text-violet-600 dark:text-violet-400" /> Pause inventory
          </h4>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {[
              ["Pauses", pauseInventory.pauseCount ?? 0],
              ["Longest", `${Number(pauseInventory.longestPause || 0).toFixed(1)}s`],
              ["3s+ pauses", pauseInventory.pausesOver3s ?? 0],
              ["Average", `${Number(pauseInventory.averagePause || 0).toFixed(1)}s`],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900"
              >
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {label}
                </p>
                <p className="mt-0.5 text-base font-black text-slate-900 dark:text-white">{value}</p>
              </div>
            ))}
          </div>

          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span>Speech {speechPct}%</span>
              <span>Silence {Math.max(0, 100 - speechPct)}%</span>
            </div>
            <ProgressBar value={speechPct} tone="teal" />
          </div>

          {disturbances.length ? (
            <div className="mt-3 space-y-1">
              {disturbances.slice(0, 3).map((item, index) => (
                <div
                  key={`${item.start}-${index}`}
                  className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                >
                  <span className="flex items-center gap-1 font-semibold">
                    <AlertTriangle className="h-3 w-3" /> {item.type}
                  </span>
                  <span className="font-mono">
                    {formatClock(item.start)}–{formatClock(item.end)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-300">
              Clean audio — no major noise spikes detected.
            </p>
          )}
        </div>
      </div>

      {cues.length ? (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {cues.slice(0, 3).map((cue) => (
            <div
              key={cue.title}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50"
            >
              <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" /> {cue.title}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                {cue.detail}
              </p>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export default AudioSignalPanel;
