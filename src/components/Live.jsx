import { useCallback, useEffect, useRef, useState } from "react";
import { FaceLandmarker, FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import { FACE_MODEL_URL, MEDIAPIPE_WASM_URL, POSE_MODEL_URL } from "../lib/mediapipe";
import { clearTrackingOverlay, drawTrackingOverlay } from "../lib/visionOverlay";
import {
  Activity,
  Bug,
  Eye,
  EyeOff,
  History,
  Meh,
  Move,
  ShieldAlert,
  Smile,
  Sparkles,
} from "lucide-react";
import Navbar, { AppFooter } from "./layout/Navbar";
import { getQuickTip } from "../services/ai";
import { PageHeader, ProgressBar, ScoreRing, StatusPill, cn } from "./ui/Primitives";

const MOVEMENT_THRESHOLD = 0.005;
const STATIC_LIMIT_MS = 60000;

const getEmotionIcon = (label) => {
  if (label === "Happy") return <Smile className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />;
  return <Meh className="h-6 w-6 text-slate-500 dark:text-slate-400" />;
};

const Live = ({ userRole }) => {
  const [score, setScore] = useState(50);
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [modelError, setModelError] = useState("");

  const [gazeStatus, setGazeStatus] = useState("Initializing…");
  const [movementIntensity, setMovementIntensity] = useState(0);
  const [movementLabel, setMovementLabel] = useState("Detecting…");
  const [staticTimer, setStaticTimer] = useState(0);
  const [debugMetrics, setDebugMetrics] = useState({ pitchRatio: 0, eyeScore: 0 });
  const [currentEmotion, setCurrentEmotion] = useState({ label: "Neutral", confidence: 0 });
  const [logs, setLogs] = useState([]);
  const [quickTip, setQuickTip] = useState(null);
  const [isTipLoading, setIsTipLoading] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const landmarkerRef = useRef(null);
  const poseLandmarkerRef = useRef(null);
  const requestRef = useRef(null);
  const streamRef = useRef(null);
  const lastVideoTimeRef = useRef(-1);
  const lastNosePosRef = useRef({ x: 0.5, y: 0.5 });
  const lastStaticPenaltyRef = useRef(0);
  const timersRef = useRef({
    staticStart: Date.now(),
    readingStart: null,
    focusStart: null,
  });

  const addLog = useCallback((message, type = "info") => {
    const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setLogs((prev) => [{ time, message, type }, ...prev].slice(0, 12));
  }, []);

  const stopWebcam = useCallback(() => {
    if (requestRef.current) {
      cancelAnimationFrame(requestRef.current);
      requestRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    clearTrackingOverlay(canvasRef.current);
    setCameraActive(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadModel = async () => {
      try {
        const filesetResolver = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
        const createFace = (delegate) =>
          FaceLandmarker.createFromOptions(filesetResolver, {
            baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate },
            outputFaceBlendshapes: true,
            runningMode: "VIDEO",
            numFaces: 1,
          });
        const createPose = (delegate) =>
          PoseLandmarker.createFromOptions(filesetResolver, {
            baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate },
            runningMode: "VIDEO",
            numPoses: 1,
          });

        let landmarker;
        try {
          landmarker = await createFace("GPU");
        } catch {
          landmarker = await createFace("CPU");
        }

        let poseLandmarker = null;
        try {
          poseLandmarker = await createPose("GPU");
        } catch {
          try {
            poseLandmarker = await createPose("CPU");
          } catch (poseError) {
            console.warn("Pose landmarker unavailable:", poseError);
          }
        }
        if (cancelled) {
          landmarker?.close?.();
          poseLandmarker?.close?.();
          return;
        }
        landmarkerRef.current = landmarker;
        poseLandmarkerRef.current = poseLandmarker;
        setIsModelLoaded(true);
        addLog("Vision models loaded. Vector tracking is live.", "success");
      } catch (error) {
        console.error("MediaPipe load failed:", error);
        if (!cancelled) {
          setModelError("Could not load the vision model. Check your internet connection.");
          addLog("Failed to load vision model.", "error");
        }
      }
    };

    loadModel();
    return () => {
      cancelled = true;
      stopWebcam();
      landmarkerRef.current?.close?.();
      poseLandmarkerRef.current?.close?.();
      landmarkerRef.current = null;
      poseLandmarkerRef.current = null;
    };
  }, [addLog, stopWebcam]);

  const predictWebcam = useCallback(() => {
    const video = videoRef.current;
    const landmarker = landmarkerRef.current;
    const now = Date.now();

    if (video && landmarker && video.readyState >= 2) {
      if (video.currentTime !== lastVideoTimeRef.current) {
        lastVideoTimeRef.current = video.currentTime;
        const timestamp = performance.now();
        const result = landmarker.detectForVideo(video, timestamp);
        const poseResult = poseLandmarkerRef.current?.detectForVideo(video, timestamp);
        drawTrackingOverlay(canvasRef.current, video, {
          faceLandmarks: result.faceLandmarks?.[0],
          poseLandmarks: poseResult?.landmarks?.[0],
          fit: "cover",
          mirrored: true,
        });

        if (result.faceBlendshapes?.length && result.faceLandmarks?.length) {
          const shapes = result.faceBlendshapes[0].categories;
          const landmarks = result.faceLandmarks[0];
          const getShape = (name) => shapes.find((item) => item.categoryName === name)?.score || 0;

          const happyScore = (getShape("mouthSmileLeft") + getShape("mouthSmileRight")) / 2;
          const emotionLabel = happyScore > 0.35 ? "Happy" : "Neutral";
          setCurrentEmotion({ label: emotionLabel, confidence: happyScore });

          const nose = landmarks[1];
          const chin = landmarks[152];
          const forehead = landmarks[10];
          const noseToChin = Math.abs(chin.y - nose.y);
          const noseToForehead = Math.abs(nose.y - forehead.y);
          const headPitchRatio = noseToChin / (noseToForehead || 1);
          const eyeLookDown = (getShape("eyeLookDownLeft") + getShape("eyeLookDownRight")) / 2;
          const isReading = headPitchRatio < 1.0 || eyeLookDown > 0.6;

          setGazeStatus(isReading ? "Reading / looking down" : "Focused on class");
          setDebugMetrics({ pitchRatio: headPitchRatio, eyeScore: eyeLookDown });

          if (isReading) {
            timersRef.current.focusStart = null;
            if (!timersRef.current.readingStart) timersRef.current.readingStart = now;
            else if (now - timersRef.current.readingStart > 30000) {
              setScore((current) => Math.max(0, current - 2));
              addLog("Penalty (-2): reading for 30 seconds.", "warning");
              timersRef.current.readingStart = now;
            }
          } else {
            timersRef.current.readingStart = null;
            if (!timersRef.current.focusStart) timersRef.current.focusStart = now;
            else if (now - timersRef.current.focusStart > 60000) {
              setScore((current) => Math.min(100, current + 1));
              addLog("Reward (+1): focused for one minute.", "success");
              timersRef.current.focusStart = now;
            }
          }

          const prevNose = lastNosePosRef.current;
          const dist = Math.hypot(nose.x - prevNose.x, nose.y - prevNose.y);
          setMovementIntensity((prev) => prev * 0.9 + Math.min(100, dist * 5000) * 0.1);

          if (dist > MOVEMENT_THRESHOLD) {
            setMovementLabel("Dynamic / active");
            timersRef.current.staticStart = now;
            lastStaticPenaltyRef.current = 0;
            setStaticTimer(0);
          } else {
            setMovementLabel("Stationary");
            const staticElapsed = now - timersRef.current.staticStart;
            setStaticTimer(staticElapsed / 1000);
            if (
              staticElapsed > STATIC_LIMIT_MS &&
              now - lastStaticPenaltyRef.current > 60000
            ) {
              lastStaticPenaltyRef.current = now;
              setScore((current) => Math.max(0, current - 3));
              addLog("Penalty (-3): static for one minute.", "warning");
            }
          }

          lastNosePosRef.current = { x: nose.x, y: nose.y };
        }
      }
    }

    requestRef.current = requestAnimationFrame(predictWebcam);
  }, [addLog]);

  const startWebcam = async () => {
    stopWebcam();
    setModelError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
      });
      streamRef.current = stream;
      if (!videoRef.current) return;
      videoRef.current.srcObject = stream;
      await new Promise((resolve) => {
        videoRef.current.onloadeddata = resolve;
      });
      setCameraActive(true);
      setScore(50);
      const now = Date.now();
      timersRef.current = {
        staticStart: now,
        readingStart: null,
        focusStart: now,
      };
      lastStaticPenaltyRef.current = now;
      predictWebcam();
      addLog("Monitoring started.", "success");
    } catch (error) {
      console.error("Webcam error:", error);
      addLog("Could not access the webcam.", "error");
      setModelError("Camera permission was denied or no camera was found.");
    }
  };

  const handleStop = () => {
    stopWebcam();
    addLog("Monitoring stopped.", "info");
  };

  const handleQuickTip = async () => {
    setIsTipLoading(true);
    setQuickTip(null);
    try {
      const tip = await getQuickTip({
        emotion: currentEmotion.label,
        movement: movementLabel,
        gaze: gazeStatus,
      });
      setQuickTip(tip);
      addLog("Coaching tip generated.", "info");
    } catch {
      addLog("Could not generate a tip.", "error");
    } finally {
      setIsTipLoading(false);
    }
  };

  const scoreTone = !cameraActive
    ? "stroke-slate-300 dark:stroke-slate-700"
    : score < 70
      ? "stroke-rose-500"
      : score < 85
        ? "stroke-amber-500"
        : "stroke-teal-500 dark:stroke-teal-300";

  return (
    <div className="page page-glow">
      <Navbar userRole={userRole} />
      <main className="container-page pb-16">
        <PageHeader
          eyebrow="Live monitor"
          title="Private practice studio"
          description="Use your webcam for private gaze and movement practice. Nothing is uploaded, saved or used for formal evaluation."
          actions={
            <StatusPill tone={cameraActive ? "teal" : "slate"}>
              <Activity className={cn("h-3.5 w-3.5", cameraActive && "animate-pulse")} />
              {cameraActive ? "Monitoring live" : "Camera idle"}
            </StatusPill>
          }
        />

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div className="card overflow-hidden">
              <div className="relative flex aspect-video items-center justify-center bg-slate-950">
                {!isModelLoaded && !modelError ? (
                  <div className="flex flex-col items-center gap-3 p-4 text-center text-slate-400">
                    <Activity className="h-8 w-8 animate-pulse text-teal-400" />
                    <p className="text-sm">Loading face landmark model…</p>
                  </div>
                ) : null}

                {modelError ? (
                  <div className="max-w-sm p-6 text-center text-rose-300">
                    <ShieldAlert className="mx-auto h-8 w-8" />
                    <p className="mt-3 text-sm">{modelError}</p>
                  </div>
                ) : null}

                {!cameraActive && isModelLoaded && !modelError ? (
                  <button type="button" onClick={startWebcam} className="btn btn-primary absolute z-20">
                    <Eye className="h-4 w-4" /> Start monitoring
                  </button>
                ) : null}

                {cameraActive ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="btn btn-danger absolute right-3 top-3 z-20 px-3 py-2 text-xs"
                  >
                    <EyeOff className="h-4 w-4" /> Stop
                  </button>
                ) : null}

                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={cn(
                    "h-full w-full -scale-x-100 object-cover transition-opacity duration-500",
                    cameraActive ? "opacity-100" : "opacity-30"
                  )}
                />
                <canvas
                  ref={canvasRef}
                  className={cn(
                    "pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-500",
                    cameraActive ? "opacity-100" : "opacity-0"
                  )}
                  aria-hidden="true"
                />

                {cameraActive ? (
                  <div className="absolute left-3 top-3 flex flex-col gap-2">
                    <StatusPill tone={gazeStatus.includes("Reading") ? "amber" : "teal"}>
                      {gazeStatus.includes("Reading") ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      {gazeStatus}
                    </StatusPill>
                    <div className="rounded-lg border border-white/10 bg-slate-950/70 p-2 font-mono text-[10px] text-slate-300 backdrop-blur">
                      <div className="mb-1 flex items-center gap-1 border-b border-white/10 pb-1 text-slate-400">
                        <Bug className="h-3 w-3" /> Calibration
                      </div>
                      <div className="flex justify-between gap-4">
                        <span>Pitch</span>
                        <span>{debugMetrics.pitchRatio.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span>Eyes</span>
                        <span>{debugMetrics.eyeScore.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                ) : null}

              </div>
            </div>

            <div className="card p-6">
              <div className="flex items-center justify-between gap-4">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Move className="h-4 w-4 text-amber-500" /> Body movement and energy
                </h2>
                <StatusPill tone={movementLabel === "Stationary" ? "amber" : "teal"}>
                  {movementLabel}
                </StatusPill>
              </div>
              <div className="mt-4 space-y-2">
                <ProgressBar value={movementIntensity} tone={movementLabel === "Stationary" ? "amber" : "teal"} />
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Intensity {Math.round(movementIntensity)}%</span>
                  {movementLabel === "Stationary" ? (
                    <span>
                        Next nudge in{" "}
                      <span className="font-bold text-amber-600 dark:text-amber-400">
                        {Math.max(0, STATIC_LIMIT_MS / 1000 - staticTimer).toFixed(0)}s
                      </span>
                    </span>
                  ) : (
                    <span>Active movement earns focus rewards</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="card p-6">
              <ScoreRing
                value={score}
                size={140}
                label="Practice focus"
                sublabel={
                  !cameraActive
                    ? "Waiting to start"
                    : score < 70
                      ? "Needs attention"
                      : score < 85
                        ? "Good, keep going"
                        : "Excellent"
                }
                tone={scoreTone}
              />
              <div className="mt-5 grid grid-cols-2 gap-3 text-center">
                <div className="card-muted p-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Movement
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">{movementLabel}</p>
                </div>
                <div className="card-muted p-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Gaze
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">{gazeStatus}</p>
                </div>
              </div>
            </div>

            <div className="card p-6">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Smile className="h-4 w-4 text-violet-500" /> Expression check
              </h2>
              <div className="mt-4 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                <span className="rounded-full border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
                  {getEmotionIcon(currentEmotion.label)}
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Dominant
                  </p>
                  <p className="text-lg font-bold text-slate-900 dark:text-white">{currentEmotion.label}</p>
                </div>
              </div>

              <div className="mt-4">
                {quickTip ? (
                  <div className="rounded-xl border border-violet-200 bg-violet-50 p-3 text-xs leading-relaxed text-violet-900 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200">
                    <span className="font-bold">Coaching tip:</span> {quickTip}
                    <button
                      type="button"
                      onClick={() => setQuickTip(null)}
                      className="ml-2 font-semibold underline"
                    >
                      Close
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleQuickTip}
                    disabled={isTipLoading || !cameraActive}
                    className="btn btn-secondary w-full"
                  >
                    <Sparkles className="h-4 w-4" />
                    {isTipLoading ? "Generating tip…" : "Generate quick tip"}
                  </button>
                )}
              </div>
            </div>

            <div className="card p-6">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <History className="h-4 w-4 text-teal-600 dark:text-teal-300" /> Activity log
              </h2>
              <div className="mt-3 h-56 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                {logs.length ? (
                  logs.map((log, index) => (
                    <div key={`${log.time}-${index}`} className="mb-1.5 flex gap-2 text-xs">
                      <span className="w-11 shrink-0 font-mono text-slate-400">{log.time}</span>
                      <span
                        className={cn(
                          "flex-1",
                          log.type === "success"
                            ? "text-teal-700 dark:text-teal-300"
                            : log.type === "warning"
                              ? "text-amber-700 dark:text-amber-300"
                              : log.type === "error"
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-slate-600 dark:text-slate-300"
                        )}
                      >
                        {log.message}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="pt-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    Activity will appear here once monitoring starts.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
      <AppFooter />
    </div>
  );
};

export default Live;
