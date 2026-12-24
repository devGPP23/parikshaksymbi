import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Brain,
  CheckCircle2,
  Clock3,
  FileText,
  FileVideo,
  GraduationCap,
  ListChecks,
  Mic2,
  ScanFace,
  Sparkles,
  Target,
  UploadCloud,
  UserRound,
  X,
} from "lucide-react";
import { FilesetResolver, FaceLandmarker, PoseLandmarker } from "@mediapipe/tasks-vision";
import { FACE_MODEL_URL, MEDIAPIPE_WASM_URL, POSE_MODEL_URL } from "../lib/mediapipe";
import Navbar, { AppFooter } from "./layout/Navbar";
import AudioSignalPanel from "./AudioSignalPanel";
import { useFirebase } from "../context/Firebase";
import { addReport, findOrCreateTeacher, subscribeTeachers } from "../services/db";
import {
  evaluateLecture,
  fetchAiStatus,
  generateAudioReport,
  transcribeAudio,
} from "../services/ai";
import { formatBytes, formatDate, safeText } from "../lib/format";
import { coachApi, isBackendEnabled } from "../lib/api";
import { prepareAudioForUpload } from "../lib/audioExtract";
import { getSampleReportPath } from "../lib/sample";
import { clearTrackingOverlay, drawTrackingOverlay } from "../lib/visionOverlay";
import {
  MetricCard,
  PageHeader,
  ProgressBar,
  ScoreRing,
  Spinner,
  StatusPill,
  cn,
} from "./ui/Primitives";

const SECTION_LABELS = [
  ["timelineNarrative", "Timeline narrative"],
  ["areasToImprove", "Areas to improve"],
  ["wayToImprove", "Ways to improve"],
];

const getEventTime = (seconds) => {
  const safe = Math.max(0, seconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  if (hours) return `${hours}:${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  return `${minutes}:${secs.toString().padStart(2, "0")}`;
};

const Upload = ({ userRole }) => {
  const navigate = useNavigate();
  const { currentUser, isUserLoggedIn, authProvider } = useFirebase();

  const [teachers, setTeachers] = useState([]);
  const [teacherName, setTeacherName] = useState("");
  const [subject, setSubject] = useState("");
  const [file, setFile] = useState(null);
  const [audioUrl, setAudioUrl] = useState("");
  const [pdfFile, setPdfFile] = useState(null);
  const [reference, setReference] = useState("");

  const [transcript, setTranscript] = useState("");
  const [transcribing, setTranscribing] = useState(false);
  const [notice, setNotice] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const [isAnalyzingVideo, setIsAnalyzingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoStatus, setVideoStatus] = useState("");
  const [videoMetrics, setVideoMetrics] = useState(null);
  const [isAnalyzingAudio, setIsAnalyzingAudio] = useState(false);
  const [acousticProfile, setAcousticProfile] = useState(null);
  const [mediaDuration, setMediaDuration] = useState(0);

  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalStatus, setEvalStatus] = useState("");
  const [combinedReport, setCombinedReport] = useState(null);
  const [audioReport, setAudioReport] = useState(null);
  const [groundedCoach, setGroundedCoach] = useState(null);
  const [savedReportLink, setSavedReportLink] = useState(null);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [serverAi, setServerAi] = useState(false);

  const fileInputRef = useRef(null);
  const pdfInputRef = useRef(null);
  const videoRef = useRef(null);
  const trackingCanvasRef = useRef(null);
  const modelsRef = useRef(null);
  const videoObjectUrlRef = useRef("");
  const preparedAudioRef = useRef(null);
  const audioSignalRef = useRef({});
  const analysisTokenRef = useRef(0);

  const isVideo = Boolean(file && file.type.startsWith("video"));
  const isAudio = Boolean(file && file.type.startsWith("audio"));

  useEffect(() => {
    const unsubscribe = subscribeTeachers(
      (data) => setTeachers(data),
      (error) => console.warn("Could not load teachers:", error)
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    fetchAiStatus().then((status) => {
      if (active) setServerAi(Boolean(status?.llmEnabled));
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(
    () => () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    },
    [audioUrl]
  );

  useEffect(
    () => () => {
      if (videoObjectUrlRef.current) {
        URL.revokeObjectURL(videoObjectUrlRef.current);
        videoObjectUrlRef.current = "";
      }
      modelsRef.current
        ?.then(({ faceLandmarker, poseLandmarker }) => {
          faceLandmarker?.close?.();
          poseLandmarker?.close?.();
        })
        .catch(() => {});
    },
    []
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !isVideo) return undefined;
    let frame = null;
    let lastTime = -1;
    let cancelled = false;

    const draw = async () => {
      if (cancelled) return;
      const models = modelsRef.current;
      if (models && video.readyState >= 2 && !video.paused && video.currentTime !== lastTime) {
        lastTime = video.currentTime;
        try {
          const { faceLandmarker, poseLandmarker } = await models;
          const face = faceLandmarker.detectForVideo(video, performance.now());
          const pose = poseLandmarker.detectForVideo(video, performance.now());
          drawTrackingOverlay(trackingCanvasRef.current, video, {
            faceLandmarks: face.faceLandmarks?.[0],
            poseLandmarks: pose.landmarks?.[0],
            fit: "contain",
          });
        } catch {
          /* keep the last overlay frame */
        }
      }
      frame = requestAnimationFrame(draw);
    };

    const handlePlay = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const handlePause = () => {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = null;
      }
    };

    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    return () => {
      cancelled = true;
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [isVideo, videoMetrics]);

  const getModels = async () => {
    if (modelsRef.current) return modelsRef.current;
    modelsRef.current = (async () => {
      const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
      const createFace = async (delegate) =>
        FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate },
          outputFaceBlendshapes: true,
          runningMode: "VIDEO",
          numFaces: 1,
        });
      const createPose = async (delegate) =>
        PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate },
          runningMode: "VIDEO",
          numPoses: 1,
        });

      let faceLandmarker;
      try {
        faceLandmarker = await createFace("GPU");
      } catch {
        faceLandmarker = await createFace("CPU");
      }

      let poseLandmarker;
      try {
        poseLandmarker = await createPose("GPU");
      } catch {
        poseLandmarker = await createPose("CPU");
      }

      return { faceLandmarker, poseLandmarker };
    })().catch((error) => {
      modelsRef.current = null;
      throw error;
    });
    return modelsRef.current;
  };

  const runVideoAnalysis = async (videoFile, token) => {
    if (!videoFile || !videoRef.current) return;
    setIsAnalyzingVideo(true);
    setVideoMetrics(null);
    setVideoProgress(0);
    setVideoStatus("Loading vision models…");

    try {
      const { faceLandmarker, poseLandmarker } = await getModels();
      if (token !== analysisTokenRef.current) return;

      const video = videoRef.current;
      if (videoObjectUrlRef.current) {
        URL.revokeObjectURL(videoObjectUrlRef.current);
      }
      const url = URL.createObjectURL(videoFile);
      videoObjectUrlRef.current = url;
      video.src = url;
      video.load();

      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("Video load timed out.")), 20000);
        video.onloadeddata = () => {
          clearTimeout(timeout);
          resolve();
        };
        video.onerror = () => {
          clearTimeout(timeout);
          reject(new Error("Video could not be loaded."));
        };
        if (video.readyState >= 2) {
          clearTimeout(timeout);
          resolve();
        }
      });

      const duration = video.duration;
      if (!Number.isFinite(duration) || duration === 0) {
        throw new Error("Could not read the video duration.");
      }

      setMediaDuration(duration);
      const step = Math.max(0.5, duration / 240);
      setVideoStatus("Processing frames…");

      const stats = {
        total_time: duration,
        focused_sec: 0,
        reading_sec: 0,
        board_work_sec: 0,
        stationary_sec: 0,
        happy_sec: 0,
        neutral_sec: 0,
        closed_posture_sec: 0,
        writing_count: 0,
        movement_scores: [],
      };
      const events = [];
      let previousNose = null;
      let stickyWriting = 0;
      let stickyPointing = 0;
      let lastEventSecond = -5;
      let frameIndex = 0;

      for (let time = 0; time < duration; time += step) {
        if (token !== analysisTokenRef.current) return;
        video.currentTime = time;
        await new Promise((resolve) => {
          const handler = () => {
            video.removeEventListener("seeked", handler);
            resolve();
          };
          video.addEventListener("seeked", handler);
          setTimeout(resolve, 250);
        });

        const timestamp = time * 1000;
        const faceResult = faceLandmarker.detectForVideo(video, timestamp);
        const poseResult = poseLandmarker.detectForVideo(video, timestamp);
        drawTrackingOverlay(trackingCanvasRef.current, video, {
          faceLandmarks: faceResult.faceLandmarks?.[0],
          poseLandmarks: poseResult.landmarks?.[0],
          fit: "contain",
        });

        let isWriting = false;
        let isPointing = false;
        let isReading = false;
        let isHappy = false;

        if (faceResult.faceBlendshapes?.length) {
          const categories = faceResult.faceBlendshapes[0].categories;
          const score = (name) => categories.find((item) => item.categoryName === name)?.score || 0;

          const smile = (score("mouthSmileLeft") + score("mouthSmileRight")) / 2;
          if (smile > 0.5) {
            isHappy = true;
            stats.happy_sec += step;
          }

          const lookDown = (score("eyeLookDownLeft") + score("eyeLookDownRight")) / 2;
          if (lookDown > 0.75) isReading = true;
        }

        if (poseResult.landmarks?.length) {
          const pose = poseResult.landmarks[0];
          const nose = pose[0];
          const leftWrist = pose[15];
          const rightWrist = pose[16];
          const leftShoulder = pose[11];
          const rightShoulder = pose[12];

          if (previousNose) {
            const distance = Math.hypot(nose.x - previousNose.x, nose.y - previousNose.y);
            stats.movement_scores.push(Math.min(100, distance * 5000));
            if (distance < 0.005) {
              stats.stationary_sec += step;
            }
          }
          previousNose = nose;

          const wristDistance = Math.abs(leftWrist.x - rightWrist.x);
          if (wristDistance < 0.2 && leftWrist.y > leftShoulder.y) stats.closed_posture_sec += step;

          if (leftWrist.y < leftShoulder.y || rightWrist.y < rightShoulder.y) stickyWriting = 4;
          if (
            Math.abs(leftWrist.x - leftShoulder.x) > 0.25 ||
            Math.abs(rightWrist.x - rightShoulder.x) > 0.25
          ) {
            stickyPointing = 4;
          }
        }

        if (stickyWriting > 0) {
          isWriting = true;
          stats.board_work_sec += step;
          stats.writing_count += 1;
          stickyWriting -= 1;
        } else if (stickyPointing > 0) {
          isPointing = true;
          stats.writing_count += 0.5;
          stickyPointing -= 1;
        }

        if (isWriting) {
          /* board work counted above */
        } else if (isPointing) {
          /* pointing counted above */
        } else if (isReading) {
          stats.reading_sec += step;
        } else {
          stats.focused_sec += step;
          if (!isHappy) stats.neutral_sec += step;
        }

        if (Math.floor(time) % 5 === 0 && Math.floor(time) >= lastEventSecond + 5) {
          lastEventSecond = Math.floor(time);
          if (isWriting || stats.board_work_sec > 0.15 * (time + step)) {
            events.push({ time: getEventTime(time), type: "Board work", desc: "Writing on the board" });
          } else if (isPointing) {
            events.push({ time: getEventTime(time), type: "Gesture", desc: "Pointing or explaining" });
          } else if (isHappy) {
            events.push({ time: getEventTime(time), type: "Emotion", desc: "Smiling / positive" });
          } else if (isReading) {
            events.push({ time: getEventTime(time), type: "Gaze", desc: "Reading notes" });
          } else {
            events.push({ time: getEventTime(time), type: "Engagement", desc: "Focused on class" });
          }
          if (events.length > 120) events.shift();
        }

        frameIndex += 1;
        if (frameIndex % 4 === 0) {
          setVideoProgress(Math.round((time / duration) * 100));
        }
      }

      if (token !== analysisTokenRef.current) return;

      const safeDuration = duration || 1;
      const metrics = {
        focusRatio: stats.focused_sec / safeDuration,
        readingRatio: stats.reading_sec / safeDuration,
        boardRatio: stats.board_work_sec / safeDuration,
        postureRatio: stats.closed_posture_sec / safeDuration,
        happyRatio: stats.happy_sec / safeDuration,
      };

      setVideoMetrics({ metrics, stats, events, raw_duration: duration });
      setVideoProgress(100);
      setVideoStatus(`Video analysis complete · ${events.length} events detected`);
      setNotice({ tone: "teal", message: "Video behavioural analysis is ready." });
    } catch (error) {
      console.error("Video analysis failed:", error);
      setVideoStatus(`Video analysis unavailable: ${error.message}`);
      setNotice({
        tone: "amber",
        message: "Video analysis could not complete. You can still generate a content and audio report.",
      });
    } finally {
      if (token === analysisTokenRef.current) setIsAnalyzingVideo(false);
    }
  };

  const resetAnalysis = () => {
    analysisTokenRef.current += 1;
    clearTrackingOverlay(trackingCanvasRef.current);
    setVideoMetrics(null);
    setVideoProgress(0);
    setVideoStatus("");
    setAcousticProfile(null);
    setIsAnalyzingAudio(false);
    setCombinedReport(null);
    setAudioReport(null);
    setGroundedCoach(null);
    setSavedReportLink(null);
    setEvalStatus("");
    setIsEvaluating(false);
    setIsAnalyzingVideo(false);
  };

  const handleFile = (selected) => {
    if (!selected) return;
    analysisTokenRef.current += 1;
    const token = analysisTokenRef.current;
    if (audioUrl) URL.revokeObjectURL(audioUrl);

    setFile(selected);
    setAudioUrl(URL.createObjectURL(selected));
    setTranscript("");
    setNotice(null);
    resetAnalysis();
    analysisTokenRef.current = token;

    if (videoRef.current && !selected.type.startsWith("video")) {
      videoRef.current.removeAttribute("src");
      videoRef.current.load();
    }

    const media = document.createElement(selected.type.startsWith("video") ? "video" : "audio");
    media.preload = "metadata";
    media.src = URL.createObjectURL(selected);
    media.onloadedmetadata = () => {
      if (Number.isFinite(media.duration)) setMediaDuration(media.duration);
      URL.revokeObjectURL(media.src);
    };

    setTranscribing(true);
    setIsAnalyzingAudio(true);
    setAcousticProfile(null);
    preparedAudioRef.current = null;
    audioSignalRef.current = {};

    prepareAudioForUpload(selected)
      .then(({ audioFile, metrics, acousticProfile: profile }) => {
        if (token !== analysisTokenRef.current) return null;
        preparedAudioRef.current = audioFile || selected;
        audioSignalRef.current = metrics || {};
        if (profile) setAcousticProfile(profile);
        setIsAnalyzingAudio(false);
        if (metrics?.duration) setMediaDuration(metrics.duration);
        return transcribeAudio(audioFile || selected, { subject });
      })
      .then((result) => {
        if (!result || token !== analysisTokenRef.current) return;
        setTranscript(result.text || "");
        if (result.error) setNotice({ tone: "amber", message: result.error });
      })
      .catch((error) => {
        if (token !== analysisTokenRef.current) return;
        setIsAnalyzingAudio(false);
        setNotice({ tone: "rose", message: `Transcription failed: ${error.message}` });
      })
      .finally(() => {
        if (token === analysisTokenRef.current) {
          setIsAnalyzingAudio(false);
          setTranscribing(false);
        }
      });

    if (selected.type.startsWith("video")) {
      runVideoAnalysis(selected, token);
    } else {
      setVideoStatus("");
    }
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) handleFile(dropped);
  };

  const openSampleReport = async () => {
    setSampleBusy(true);
    const path = await getSampleReportPath();
    if (path) navigate(path);
    else setNotice({ tone: "amber", message: "No sample report is available yet. Run one evaluation first." });
    setSampleBusy(false);
  };

  const clearFile = () => {
    analysisTokenRef.current += 1;
    if (videoObjectUrlRef.current) {
      URL.revokeObjectURL(videoObjectUrlRef.current);
      videoObjectUrlRef.current = "";
    }
    preparedAudioRef.current = null;
    audioSignalRef.current = {};
    setFile(null);
    setAudioUrl("");
    setTranscript("");
    resetAnalysis();
    setMediaDuration(0);
    clearTrackingOverlay(trackingCanvasRef.current);
    if (videoRef.current) {
      videoRef.current.removeAttribute("src");
      videoRef.current.load();
    }
  };

  const evaluate = async () => {
    if (isEvaluating) return;
    if (!file && !transcript.trim()) {
      setNotice({ tone: "rose", message: "Upload a recording before evaluating." });
      return;
    }
    if (!transcript.trim()) {
      setNotice({ tone: "rose", message: "Wait for transcription to finish, or add the transcript manually." });
      return;
    }

    setIsEvaluating(true);
    setCombinedReport(null);
    setAudioReport(null);
    setEvalStatus("Preparing multimodal context…");

    try {
      const duration = videoMetrics?.raw_duration || mediaDuration || 0;
      const aiActive = serverAi && (!isBackendEnabled || isUserLoggedIn);
      setEvalStatus(
        aiActive ? "Asking Gemini for the pedagogical report…" : "Building local report…"
      );

      const audioSource = preparedAudioRef.current || file;
      const [report, audioAnalysisRaw] = await Promise.all([
        evaluateLecture({
          transcript,
          reference: reference || "",
          pdfFile,
          videoMetrics,
          subject,
          teacherName,
        }),
        audioSource
          ? generateAudioReport({
              file: audioSource,
              duration,
              signalMetrics: audioSignalRef.current || {},
              transcript,
              timeline: acousticProfile?.localTimeline || null,
            })
          : Promise.resolve(null),
      ]);

      const mergedAudioAnalysis =
        audioAnalysisRaw || acousticProfile
          ? {
              ...(audioAnalysisRaw || {}),
              duration: duration || acousticProfile?.duration || 0,
              timeline:
                audioAnalysisRaw?.timeline?.length
                  ? audioAnalysisRaw.timeline
                  : acousticProfile?.localTimeline || [],
              disturbances:
                audioAnalysisRaw?.disturbances?.length
                  ? audioAnalysisRaw.disturbances
                  : acousticProfile?.disturbances || [],
              acousticProfile: acousticProfile || null,
            }
          : null;

      setCombinedReport(report);
      setAudioReport(mergedAudioAnalysis);

      const sessionType = isVideo ? "video" : isAudio ? "audio" : "transcript";

      if (teacherName.trim()) {
        if (authProvider === "backend" && !isUserLoggedIn) {
          setEvalStatus("Evaluation complete. Sign in to save.");
          setNotice({
            tone: "amber",
            message: "Evaluation complete. Sign in to save this report and unlock Gemini coaching.",
          });
        } else {
          try {
            setEvalStatus("Saving report to the instructor profile…");
            const teacher = await findOrCreateTeacher(teacherName, subject || report.subject);
            const reportId = await addReport(teacher.id, {
              ...report,
              type: sessionType,
              audio_analysis: mergedAudioAnalysis || {},
              analyzedBy: currentUser?.displayName || "Instructor",
              userRole,
              transcript: transcript.slice(0, 200000),
              transcript_excerpt: transcript.slice(0, 1200),
              videoMetrics: videoMetrics || null,
            });
            setSavedReportLink({ teacherId: teacher.id, reportId });
            setEvalStatus("Evaluation complete and saved.");
            setNotice({
              tone: "teal",
              message: `Report saved to ${teacher.name}'s profile.`,
            });

            if (isBackendEnabled && isUserLoggedIn) {
              setEvalStatus("Running evidence-grounded coach…");
              setNotice({
                tone: "teal",
                message: "Report saved. Running the evidence-grounded coach…",
              });
              try {
                const grounded = await coachApi.run(reportId);
                setGroundedCoach(grounded.coach);
                setNotice({
                  tone: "teal",
                  message: `Grounded coach ready · ${Math.round(
                    (grounded.coach.confidence || 0) * 100
                  )}% confidence · ${Math.round(
                    (grounded.coach.grounding?.coverage || 0) * 100
                  )}% evidence coverage.`,
                });
              } catch (coachError) {
                console.error("Grounded coach failed:", coachError);
                setNotice({
                  tone: "amber",
                  message: `Report saved, but grounded coaching failed: ${coachError.message}`,
                });
              }
            }
          } catch (saveError) {
            console.error("Report save failed:", saveError);
            setEvalStatus("Evaluation complete, but the report was not saved.");
            setNotice({
              tone: "amber",
              message: `Evaluation is ready, but saving failed: ${saveError.message}`,
            });
          }
        }
      } else {
        setEvalStatus("Evaluation complete.");
        setNotice({
          tone: "amber",
          message: "Evaluation complete. Add an instructor name to save this report to a profile.",
        });
      }
    } catch (error) {
      console.error("Evaluation failed:", error);
      setEvalStatus("Evaluation failed.");
      setNotice({ tone: "rose", message: error?.message || "Evaluation failed. Please try again." });
    } finally {
      setIsEvaluating(false);
    }
  };

  const summary = useMemo(() => {
    if (!combinedReport) return null;
    const metrics = combinedReport.metrics || {};
    return {
      subject: combinedReport.subject || subject || "Classroom session",
      rating: Number(combinedReport.overall_rating) || 0,
      improvement: Number(combinedReport.improvement_percentage) || 0,
      engagement: metrics.student_engagement ?? "—",
      clarity: metrics.clarity_score ?? "—",
      body: combinedReport.video_analysis?.body_language_score ?? "—",
      coverage: combinedReport.syllabus_coverage?.score ?? "—",
    };
  }, [combinedReport, subject]);

  const hasVideo = Boolean(
    videoMetrics?.raw_duration || videoMetrics?.events?.length || videoMetrics?.metrics
  );
  const scoreSections = combinedReport
    ? [
        { label: "Engagement", value: summary.engagement, tone: "teal" },
        { label: "Clarity", value: summary.clarity, tone: "sky" },
        { label: "Body language", value: summary.body, tone: "violet" },
        { label: "Syllabus coverage", value: summary.coverage, tone: "amber" },
      ].filter((metric) => metric.value !== "—" && metric.value !== null && metric.value !== undefined)
    : [];

  return (
    <div className="page page-glow">
      <Navbar userRole={userRole} />
      <main className="container-page pb-16">
        <PageHeader
          eyebrow="Unified Multimodal Analyser"
          title="Video, Audio & Semantic — all in one place"
          description="Drop one classroom recording and optional syllabus. Parikshak AI runs MediaPipe video tracking, deep audio waveform & pause forensics, and semantic Gemini + LangGraph RAG coaching together."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone={serverAi ? "teal" : "amber"}>
                <Sparkles className="h-3.5 w-3.5" />{" "}
                {serverAi ? "Gemini AI ready" : "Local fallback mode"}
              </StatusPill>
              <StatusPill tone="slate">
                <GraduationCap className="h-3.5 w-3.5" /> {userRole}
              </StatusPill>
              <button
                type="button"
                onClick={openSampleReport}
                disabled={sampleBusy}
                className="btn btn-secondary h-8 px-3 py-0 text-xs"
              >
                <FileText className="h-3.5 w-3.5" /> {sampleBusy ? "Opening…" : "Sample report"}
              </button>
            </div>
          }
        />

        {isBackendEnabled && !isUserLoggedIn ? (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <p>
              Sign in to unlock server-side Gemini transcription, AI evaluation, grounded coaching,
              and saved report history.
            </p>
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="btn btn-primary h-9 px-4 py-0 text-xs"
            >
              Sign in
            </button>
          </div>
        ) : null}

        {notice ? (
          <div
            className={cn(
              "mb-6 flex items-start gap-3 rounded-xl border px-4 py-3 text-sm",
              notice.tone === "rose"
                ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                : notice.tone === "amber"
                  ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                  : "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-300"
            )}
          >
            {notice.tone === "teal" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <p>{notice.message}</p>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="ml-auto rounded p-0.5 opacity-60 hover:opacity-100"
              aria-label="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        <div className="mb-6 grid gap-3 sm:grid-cols-3">
          {[
            { icon: UserRound, title: "Choose the context", copy: "Instructor and subject" },
            { icon: UploadCloud, title: "Upload a recording", copy: "Video or audio" },
            { icon: FileText, title: "Add a reference", copy: "Optional PDF or text" },
          ].map((step, index) => (
            <div key={step.title} className="card flex items-center gap-3 p-4">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-sm font-black text-white dark:bg-teal-400 dark:text-slate-950">
                {index + 1}
              </span>
              <div>
                <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                  <step.icon className="h-3.5 w-3.5 text-teal-600 dark:text-teal-300" /> {step.title}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{step.copy}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="card p-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              <div>
                <label htmlFor="teacher-name" className="label">
                  Instructor
                </label>
                <input
                  id="teacher-name"
                  list="teacher-options"
                  value={teacherName}
                  onChange={(event) => setTeacherName(event.target.value)}
                  placeholder="Type or choose an instructor"
                  className="input"
                />
                <datalist id="teacher-options">
                  {teachers.map((teacher) => (
                    <option key={teacher.id} value={teacher.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label htmlFor="subject" className="label">
                  Subject or topic
                </label>
                <input
                  id="subject"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder="e.g. Rotational motion"
                  className="input"
                />
              </div>

              <div>
                <span className="label">Recording</span>
                <div
                  onDragOver={(event) => {
                    event.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") fileInputRef.current?.click();
                  }}
                  className={cn(
                    "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition",
                    isDragging
                      ? "border-teal-400 bg-teal-50/60 dark:border-teal-400 dark:bg-teal-500/10"
                      : file
                        ? "border-teal-300 bg-teal-50/40 dark:border-teal-500/40 dark:bg-teal-500/5"
                        : "border-slate-300 hover:border-teal-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:border-teal-500/40 dark:hover:bg-slate-900/60"
                  )}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/*,audio/*"
                    onChange={(event) => handleFile(event.target.files?.[0])}
                    className="hidden"
                  />
                  {file ? (
                    <div className="flex w-full items-center gap-3 text-left">
                      <span className="rounded-xl bg-teal-100 p-2.5 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
                        {file.type.startsWith("video") ? (
                          <FileVideo className="h-5 w-5" />
                        ) : (
                          <Mic2 className="h-5 w-5" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {file.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{formatBytes(file.size)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          clearFile();
                        }}
                        className="rounded-lg p-2 text-slate-400 hover:bg-white hover:text-rose-600 dark:hover:bg-slate-800"
                        aria-label="Remove file"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <UploadCloud className="h-7 w-7 text-slate-400" />
                      <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
                        Drop a video or audio file here
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        MP4, MOV, MP3, WAV, M4A — click to browse
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <span className="label">Reference syllabus (optional)</span>
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => pdfInputRef.current?.click()}
                    className="flex w-full items-center gap-3 text-left"
                  >
                    <span className="rounded-lg bg-slate-100 p-2 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      <FileText className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-200">
                        {pdfFile ? pdfFile.name : "Upload a syllabus PDF"}
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        {pdfFile ? formatBytes(pdfFile.size) : "PDF up to 18 MB"}
                      </span>
                    </span>
                    {pdfFile ? (
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(event) => {
                          event.stopPropagation();
                          setPdfFile(null);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") setPdfFile(null);
                        }}
                        className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600"
                        aria-label="Remove PDF"
                      >
                        <X className="h-4 w-4" />
                      </span>
                    ) : null}
                  </button>
                  <input
                    ref={pdfInputRef}
                    type="file"
                    accept="application/pdf"
                    onChange={(event) => setPdfFile(event.target.files?.[0] || null)}
                    className="hidden"
                  />
                  <div className="my-3 border-t border-slate-200 dark:border-slate-800" />
                  <textarea
                    value={reference}
                    onChange={(event) => setReference(event.target.value)}
                    placeholder="Or paste the expected topics, syllabus outline or lesson plan…"
                    className="textarea h-28 border-0 p-0 focus:ring-0 dark:bg-transparent"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="label mb-0">Transcript</span>
                  {transcribing ? (
                    <StatusPill tone="sky">
                      <Spinner className="h-3 w-3" /> Transcribing
                    </StatusPill>
                  ) : transcript ? (
                    <StatusPill tone="teal">
                      <CheckCircle2 className="h-3 w-3" /> Ready
                    </StatusPill>
                  ) : null}
                </div>
                <textarea
                  value={transcript}
                  onChange={(event) => setTranscript(event.target.value)}
                  placeholder="The lecture transcript will appear here. You can also paste or edit it manually."
                  className="textarea mt-1.5 h-28"
                />
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {serverAi && (!isBackendEnabled || isUserLoggedIn)
                ? "Server-side Gemini will analyse the transcript, video metrics, audio and syllabus."
                : isBackendEnabled && !isUserLoggedIn
                  ? "Sign in to run real Gemini analysis and save to an instructor profile."
                  : "Local mode builds a structured heuristic report offline."}
            </p>
            <button
              type="button"
              onClick={evaluate}
              disabled={
                isEvaluating || transcribing || isAnalyzingVideo || (!file && !transcript.trim())
              }
              className="btn btn-primary px-6"
            >
              {isEvaluating || isAnalyzingVideo ? <Spinner /> : <Sparkles className="h-4 w-4" />}
              {isAnalyzingVideo
                ? `Analysing video (${videoProgress}%)…`
                : isEvaluating
                  ? "Generating report…"
                  : "Evaluate recording"}
            </button>
          </div>
        </div>

        <div
          className={cn(
            "card mt-6 overflow-hidden",
            !file && !videoStatus && !isAnalyzingVideo && "hidden"
          )}
        >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <ScanFace className="h-4 w-4 text-teal-600 dark:text-teal-300" /> Unified Multimodal Preview (Video · Audio · Semantic)
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {isVideo ? (
                  <StatusPill tone={isAnalyzingVideo ? "sky" : videoMetrics ? "teal" : "slate"}>
                    {isAnalyzingVideo ? <Spinner className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                    {isAnalyzingVideo ? `Video ${videoProgress}%` : videoMetrics ? "Video ready" : "Video"}
                  </StatusPill>
                ) : null}
                <StatusPill tone={isAnalyzingAudio ? "sky" : acousticProfile ? "teal" : "slate"}>
                  {isAnalyzingAudio ? <Spinner className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                  {isAnalyzingAudio ? "Audio…" : acousticProfile ? "Audio ready" : "Audio"}
                </StatusPill>
                <StatusPill tone={transcribing ? "sky" : transcript ? "teal" : "slate"}>
                  {transcribing ? <Spinner className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                  {transcribing ? "Transcript…" : transcript ? "Semantic ready" : "Semantic"}
                </StatusPill>
              </div>
            </div>

            <div className="relative bg-slate-950">
              <video
                ref={videoRef}
                controls={isVideo}
                muted
                playsInline
                className={cn("max-h-[420px] w-full bg-black object-contain", isVideo ? "block" : "hidden")}
              />
              {isVideo ? (
                <canvas
                  ref={trackingCanvasRef}
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  aria-hidden="true"
                />
              ) : null}
              {isVideo && (isAnalyzingVideo || videoMetrics) ? (
                <div className="absolute right-3 top-3 rounded-full border border-teal-400/30 bg-slate-950/80 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-teal-300 backdrop-blur">
                  Vector tracking
                </div>
              ) : null}
              {isAudio ? (
                <div className="flex items-center justify-center bg-slate-900 p-8">
                  <audio src={audioUrl} controls className="w-full max-w-md" />
                </div>
              ) : null}
              {!file ? (
                <div className="flex aspect-video items-center justify-center text-sm text-slate-500">
                  Preview will appear here.
                </div>
              ) : null}
              {isAnalyzingVideo ? (
                <>
                  <div className="scan-line" />
                  <div className="absolute left-4 top-4 rounded-lg border border-white/10 bg-slate-950/80 px-3 py-2 backdrop-blur">
                    <p className="text-xs font-bold text-teal-300">{videoStatus}</p>
                    <p className="text-[11px] text-slate-400">{videoProgress}% processed</p>
                  </div>
                </>
              ) : null}
            </div>

            {isAnalyzingVideo ? (
              <div className="border-t border-slate-200 p-4 dark:border-slate-800">
                <ProgressBar value={videoProgress} />
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Sampling frames and tracking face, gaze, posture and gestures.
                </p>
              </div>
            ) : videoStatus ? (
              <p className="border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                {videoStatus}
              </p>
            ) : null}

            {acousticProfile ? (
              <div className="border-t border-slate-200 p-5 dark:border-slate-800">
                <AudioSignalPanel acousticProfile={acousticProfile} compact />
              </div>
            ) : null}
        </div>

        {isEvaluating ? (
          <div className="card mt-6 flex items-center gap-3 p-5">
            <Spinner className="h-5 w-5 text-teal-600 dark:text-teal-300" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Generating report</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{evalStatus}</p>
            </div>
          </div>
        ) : null}

        {combinedReport && summary ? (
          <div className="mt-8 space-y-6">
            <div className="card p-6">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-base font-black text-white dark:bg-white dark:text-slate-900">
                    {(teacherName || "AI").slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-bold text-slate-900 dark:text-white">{summary.subject}</h2>
                      <StatusPill tone={combinedReport.demo ? "amber" : "teal"}>
                        <Sparkles className="h-3 w-3" /> {combinedReport.demo ? "Demo report" : "AI report"}
                      </StatusPill>
                    </div>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      {teacherName || "Instructor not linked"} · evaluated {formatDate(new Date())}
                    </p>
                    {summary.improvement ? (
                      <div className="mt-3">
                        <p className="mb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Improvement potential: {summary.improvement}%
                        </p>
                        <ProgressBar value={summary.improvement} tone="teal" className="max-w-xs" />
                      </div>
                    ) : null}
                  </div>
                </div>
                <ScoreRing
                  value={summary.rating}
                  max={5}
                  size={128}
                  label="Overall rating"
                  sublabel="Multimodal evaluation"
                />
              </div>

              <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {scoreSections.map((metric) => (
                  <div key={metric.label} className="card-muted p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {metric.label}
                    </p>
                    <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                      {metric.value}
                      {metric.value !== "—" ? <span className="text-sm text-slate-400">/100</span> : null}
                    </p>
                    <ProgressBar
                      value={Number(metric.value) || 0}
                      tone={metric.tone}
                      className="mt-2"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className={cn("grid gap-6", hasVideo && "lg:grid-cols-2")}>
              {hasVideo ? (
                <div className="card p-6">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <ScanFace className="h-4 w-4 text-sky-600 dark:text-sky-400" /> Video visual summary
                  </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {safeText(combinedReport.video_analysis?.visual_summary, "No visual summary available.")}
                </p>
                {combinedReport.video_analysis?.rubric_breakdown ? (
                  <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
                    {combinedReport.video_analysis.rubric_breakdown}
                  </p>
                ) : null}

                {videoMetrics?.events?.length ? (
                  <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <Clock3 className="h-3.5 w-3.5" /> Detected events
                    </p>
                    <div className="mt-2 space-y-1.5">
                      {videoMetrics.events.slice(0, 7).map((event, index) => (
                        <div key={`${event.time}-${index}`} className="flex gap-2 text-xs text-slate-600 dark:text-slate-300">
                          <span className="font-mono font-semibold text-teal-700 dark:text-teal-300">
                            {event.time}
                          </span>
                          <span>{event.desc}</span>
                        </div>
                      ))}
                      {videoMetrics.events.length > 7 ? (
                        <p className="text-xs italic text-slate-400">
                          +{videoMetrics.events.length - 7} more events
                        </p>
                      ) : null}
                    </div>
                  </div>
                ) : null}
                </div>
              ) : null}

              <div className="card p-6">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Brain className="h-4 w-4 text-violet-600 dark:text-violet-400" /> Qualitative analysis
                </h3>
                <div className="mt-3 space-y-4">
                  {SECTION_LABELS.map(([key, label]) => {
                    const value =
                      key === "timelineNarrative"
                        ? combinedReport.timeline_narrative
                        : combinedReport.metrics?.[label === "Areas to improve" ? "Areas to Improve" : "Way to improve"];
                    if (!value) return null;
                    return (
                      <div key={key}>
                        <p
                          className={cn(
                            "text-xs font-bold uppercase tracking-wider",
                            key === "areasToImprove"
                              ? "text-rose-600 dark:text-rose-400"
                              : key === "wayToImprove"
                                ? "text-teal-700 dark:text-teal-300"
                                : "text-slate-500 dark:text-slate-400"
                          )}
                        >
                          {label}
                        </p>
                        <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                          {safeText(value)}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {combinedReport.text_analysis ? (
                  <div className="mt-4 grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2 dark:border-slate-800">
                    {[
                      ["Student doubts", combinedReport.text_analysis.semantic_parsing],
                      ["Examples", combinedReport.text_analysis.suitable_examples],
                      ["Simplification", combinedReport.text_analysis.content_simplification],
                      ["Doubt resolution", combinedReport.text_analysis.doubt_resolution_quality],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {label}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {safeText(value)}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="card p-6">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <BookOpen className="h-4 w-4 text-amber-600 dark:text-amber-400" /> Syllabus comparison
                </h3>
                {combinedReport.syllabus_coverage ? (
                  <>
                    <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/50">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Match score</span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {combinedReport.syllabus_coverage.score ?? "—"}%
                      </span>
                    </div>
                    <div className="mt-3">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                        <ListChecks className="h-3.5 w-3.5" /> Covered topics
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {(combinedReport.syllabus_coverage.covered_topics || []).map((topic, index) => (
                          <span
                            key={`${topic}-${index}`}
                            className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-300"
                          >
                            {topic}
                          </span>
                        ))}
                        {!combinedReport.syllabus_coverage.covered_topics?.length ? (
                          <span className="text-xs text-slate-500 dark:text-slate-400">No topics listed.</span>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-3">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                        <Target className="h-3.5 w-3.5" /> Missing or weak topics
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {(combinedReport.syllabus_coverage.missing_topics || []).map((topic, index) => (
                          <span
                            key={`${topic}-${index}`}
                            className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                          >
                            {topic}
                          </span>
                        ))}
                        {!combinedReport.syllabus_coverage.missing_topics?.length ? (
                          <span className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                            All reference topics covered.
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {safeText(combinedReport.syllabus_coverage.summary, "")}
                    </p>
                  </>
                ) : (
                  <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                    Add a syllabus PDF or text reference to enable comparison.
                  </p>
                )}
              </div>

              <div className="card p-6">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Mic2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" /> Audio analysis
                </h3>
                {audioReport ? (
                  <>
                    <div className="mt-3 grid gap-2 sm:grid-cols-3">
                      {[
                        ["Clarity", audioReport.metrics?.teacher_clarity],
                        ["Engagement", audioReport.metrics?.student_engagement],
                        ["Interaction", audioReport.metrics?.interaction_quality],
                      ].map(([label, value]) => (
                        <div key={label} className="card-muted p-3 text-center">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            {label}
                          </p>
                          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                            {value ?? "—"}
                            <span className="text-xs text-slate-400">/10</span>
                          </p>
                        </div>
                      ))}
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {safeText(audioReport.summary || audioReport.interaction_summary, "No audio summary.")}
                    </p>
                    {audioReport.feedback ? (
                      <p className="mt-3 rounded-xl border-l-4 border-teal-400 bg-teal-50 px-3 py-2 text-xs leading-relaxed text-teal-900 dark:bg-teal-500/10 dark:text-teal-200">
                        {audioReport.feedback}
                      </p>
                    ) : null}
                  </>
                ) : (
                  <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                    Audio analysis appears when a recording is available.
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {teacherName
                  ? "This report is saved to the instructor's profile and appears under Insights."
                  : "Add an instructor name before evaluating to save this report to a profile."}
              </p>
              <div className="flex flex-wrap gap-2">
                {savedReportLink ? (
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/reports/${savedReportLink.teacherId}/${savedReportLink.reportId}`)
                    }
                    className="btn btn-primary"
                  >
                    <FileText className="h-4 w-4" /> Open full unified report
                  </button>
                ) : null}
                <button type="button" onClick={() => navigate("/insights")} className="btn btn-secondary">
                  <BarChart3 className="h-4 w-4" /> Open insights
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {groundedCoach ? (
          <div className="card mt-6 border-teal-200 p-6 dark:border-teal-500/30">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Sparkles className="h-4 w-4 text-teal-600 dark:text-teal-300" /> Evidence-grounded coach
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {groundedCoach.mode === "gemini" ? "Gemini" : "Rule-based baseline"} ·{" "}
                  {groundedCoach.model}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatusPill tone="teal">
                  {Math.round((groundedCoach.confidence || 0) * 100)}% confidence
                </StatusPill>
                <StatusPill tone="sky">
                  {Math.round((groundedCoach.grounding?.coverage || 0) * 100)}% evidence coverage
                </StatusPill>
                <StatusPill tone="amber">
                  {Math.round((groundedCoach.grounding?.citationPrecision || 0) * 100)}% citation
                  precision
                </StatusPill>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {(groundedCoach.coaching || []).slice(0, 3).map((action) => (
                <div key={`${action.dimension}-${action.priority}`} className="card-muted p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                    {action.label || action.dimension}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {action.action}
                  </p>
                </div>
              ))}
            </div>
            {savedReportLink ? (
              <button
                type="button"
                onClick={() =>
                  navigate(`/reports/${savedReportLink.teacherId}/${savedReportLink.reportId}`)
                }
                className="btn btn-primary mt-4"
              >
                View evidence & trace
              </button>
            ) : null}
          </div>
        ) : null}
      </main>
      <AppFooter />
    </div>
  );
};

export default Upload;

