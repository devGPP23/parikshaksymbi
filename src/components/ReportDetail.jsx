import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Brain,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Copy,
  Download,
  Flag,
  GraduationCap,
  Lightbulb,
  ListChecks,
  MessageCircle,
  Mic2,
  Printer,
  ScanFace,
  Sparkles,
  Star,
  Target,
  Trash2,
  Wand2,
} from "lucide-react";
import Navbar, { AppFooter } from "./layout/Navbar";
import VoiceCoach from "./VoiceCoach";
import { useFirebase } from "../context/Firebase";
import { deleteReport, getReport } from "../services/db";
import { coachApi, goalApi, isBackendEnabled } from "../lib/api";
import { formatClock, formatDate, safeText } from "../lib/format";
import {
  EmptyState,
  ProgressBar,
  ScoreRing,
  Spinner,
  StatusPill,
  cn,
} from "./ui/Primitives";

const timeLabel = (value) =>
  value === null || value === undefined ? "time unknown" : formatClock(value);

const evaluateFeynman = (text) => {
  const clean = text.trim();
  const words = clean.match(/[\p{L}\p{N}']+/gu) || [];
  const sentences = clean.split(/[.!?…।]+/).map((sentence) => sentence.trim()).filter(Boolean);
  const averageSentence = words.length / Math.max(1, sentences.length);
  const longWords = [...new Set(words.filter((word) => word.length > 12))].slice(0, 6);
  const examples = (clean.match(/for example|for instance|such as|imagine|think of|like a/gi) || []).length;
  const analogies = (clean.match(/similar to|think of it as|like a|imagine/gi) || []).length;
  const jargonPenalty = Math.min(16, longWords.length * 3);
  const sentencePenalty = Math.max(0, averageSentence - 16) * 1.6;
  const score = Math.round(
    Math.min(98, Math.max(35, 86 - sentencePenalty - jargonPenalty + examples * 5 + analogies * 3))
  );

  const feedback = [];
  if (averageSentence > 22) feedback.push("Shorten sentences so a younger student can follow one idea at a time.");
  if (longWords.length > 2) feedback.push(`Unpack jargon: ${longWords.join(", ")}.`);
  if (!examples) feedback.push("Add one concrete example or analogy.");
  if (score >= 80) feedback.push("Clear enough for a first explanation. Now say it aloud in under two minutes.");
  if (!feedback.length) feedback.push("Good structure. Add a check-for-understanding question at the end.");

  return {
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

const Section = ({ icon, title, children, tone = "teal" }) => {
  const Icon = icon;
  const tones = {
    teal: "text-teal-600 dark:text-teal-300",
    sky: "text-sky-600 dark:text-sky-400",
    violet: "text-violet-600 dark:text-violet-400",
    amber: "text-amber-600 dark:text-amber-400",
    rose: "text-rose-600 dark:text-rose-400",
  };
  return (
    <section className="card p-6">
      <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
        <Icon className={cn("h-4 w-4", tones[tone] || tones.teal)} /> {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
};

const TextBlock = ({ label, value, tone = "slate" }) => {
  if (!value) return null;
  const tones = {
    slate: "text-slate-500 dark:text-slate-400",
    teal: "text-teal-700 dark:text-teal-300",
    rose: "text-rose-600 dark:text-rose-400",
  };
  return (
    <div>
      <p className={cn("text-xs font-bold uppercase tracking-wider", tones[tone])}>{label}</p>
      <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{safeText(value)}</p>
    </div>
  );
};

const ReportDetail = ({ userRole }) => {
  const { teacherId, reportId } = useParams();
  const navigate = useNavigate();
  const { currentUser, isUserLoggedIn } = useFirebase();

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [coachBusy, setCoachBusy] = useState(false);
  const [coachError, setCoachError] = useState("");
  const [traceDetails, setTraceDetails] = useState(null);
  const [traceBusy, setTraceBusy] = useState(false);
  const [traceError, setTraceError] = useState("");
  const [workspace, setWorkspace] = useState(null);
  const [goalBusy, setGoalBusy] = useState(false);
  const [goalMessage, setGoalMessage] = useState("");
  const [explanation, setExplanation] = useState("");
  const [feynman, setFeynman] = useState(null);

  useEffect(() => {
    let active = true;
    getReport(teacherId, reportId)
      .then((data) => {
        if (!active) return;
        setReport(data);
        setError(data ? "" : "Report not found.");
      })
      .catch((err) => {
        if (active) setError(err.message || "Could not load the report.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [teacherId, reportId]);

  const canDelete =
    isUserLoggedIn &&
    report &&
    (userRole === "admin" || (report.createdBy && report.createdBy === currentUser?.uid));

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${report.subject || "evaluation"}-${reportId}.json`.replace(/\s+/g, "-").toLowerCase();
    link.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (!isBackendEnabled || !isUserLoggedIn) return undefined;
    let active = true;
    coachApi
      .workspace(reportId)
      .then((data) => {
        if (active) setWorkspace(data);
      })
      .catch(() => {
        if (active) setWorkspace({ chunks: [], goals: [], previous: null });
      });
    return () => {
      active = false;
    };
  }, [reportId, isUserLoggedIn]);

  const setCoachingGoal = async (action) => {
    if (!action?.dimension) return;
    setGoalBusy(true);
    setGoalMessage("");
    try {
      const result = await goalApi.create({
        reportId,
        dimension: action.dimension,
        action: action.action,
        targetScore: Math.min(5, (Number(action.baselineScore) || 3) + 1),
      });
      setWorkspace((current) => ({
        ...(current || {}),
        goals: [result.goal, ...((current?.goals || []).filter((goal) => goal.dimension !== action.dimension))],
      }));
      setGoalMessage("Goal saved. Re-record this class after 1–2 weeks to measure change.");
    } catch (error) {
      setGoalMessage(error.message || "Could not save the goal.");
    } finally {
      setGoalBusy(false);
    }
  };

  const completeGoal = async (goalId) => {
    setGoalBusy(true);
    setGoalMessage("");
    try {
      const result = await goalApi.update(goalId, "completed");
      setWorkspace((current) => ({
        ...(current || {}),
        goals: (current?.goals || []).map((goal) => (goal.id === goalId ? result.goal : goal)),
      }));
      setGoalMessage("Goal marked complete.");
    } catch (error) {
      setGoalMessage(error.message || "Could not update the goal.");
    } finally {
      setGoalBusy(false);
    }
  };

  const runFeynmanCheck = () => {
    if (!explanation.trim()) return;
    setFeynman(evaluateFeynman(explanation));
  };

  const runGroundedCoach = async () => {
    setCoachBusy(true);
    setCoachError("");
    try {
      const data = await coachApi.run(reportId);
      setReport((current) => ({
        ...current,
        aiCoach: data.coach,
        aiConfidence: data.coach.confidence,
        aiRunId: data.runId,
      }));
    } catch (error) {
      setCoachError(error.message || "Could not run grounded coaching.");
    } finally {
      setCoachBusy(false);
    }
  };

  const loadTraceDetails = async () => {
    if (!report.aiRunId) return;
    setTraceBusy(true);
    setTraceError("");
    try {
      const data = await coachApi.trace(report.aiRunId);
      setTraceDetails(data);
    } catch (error) {
      setTraceError(error.message || "Could not load the trace.");
    } finally {
      setTraceBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!canDelete) return;
    const confirmed = window.confirm("Delete this evaluation report? This cannot be undone.");
    if (!confirmed) return;
    setDeleting(true);
    try {
      await deleteReport(teacherId, reportId);
      navigate(`/insights?teacher=${teacherId}`);
    } catch (err) {
      setError(err.message || "Could not delete the report.");
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="page page-glow">
        <Navbar userRole={userRole} />
        <main className="container-page flex min-h-[60vh] items-center justify-center">
          <span className="flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
            <Spinner className="h-5 w-5" /> Loading report…
          </span>
        </main>
        <AppFooter />
      </div>
    );
  }

  if (!report) {
    return (
      <div className="page page-glow">
        <Navbar userRole={userRole} />
        <main className="container-page py-16">
          <EmptyState
            icon={GraduationCap}
            title="Report not found"
            description={error || "This report may have been deleted or the link is invalid."}
            action={
              <button type="button" onClick={() => navigate("/insights")} className="btn btn-primary">
                Back to insights
              </button>
            }
          />
        </main>
        <AppFooter />
      </div>
    );
  }

  const metrics = report.metrics || {};
  const hasVideo = Boolean(
    report.videoMetrics?.raw_duration ||
      report.videoMetrics?.events?.length ||
      report.video_analysis?.body_language_score
  );
  const reportMetrics = [
    { label: "Engagement", value: metrics.student_engagement, tone: "teal" },
    { label: "Clarity", value: metrics.clarity_score, tone: "sky" },
    { label: "Body language", value: hasVideo ? report.video_analysis?.body_language_score : null, tone: "violet" },
    { label: "Syllabus", value: report.syllabus_coverage?.score, tone: "amber" },
  ].filter((metric) => metric.value !== null && metric.value !== undefined);

  const activeGoal = (workspace?.goals || []).find((goal) => goal.status === "active") || null;
  const activeDimension =
    activeGoal && report.aiCoach
      ? (report.aiCoach.dimensions || []).find((dimension) => dimension.id === activeGoal.dimension)
      : null;
  const goalDelta =
    activeGoal &&
    activeDimension &&
    activeGoal.reportId !== report.id &&
    activeGoal.baselineScore !== null &&
    activeDimension.score !== null
      ? Number(activeDimension.score) - Number(activeGoal.baselineScore)
      : null;

  const previousDimensions = new Map(
    (workspace?.previous?.coach?.dimensions || []).map((dimension) => [dimension.id, dimension])
  );
  const comparison = (report.aiCoach?.dimensions || [])
    .map((dimension) => {
      const previous = previousDimensions.get(dimension.id);
      if (!previous || previous.score === null || dimension.score === null) return null;
      return {
        id: dimension.id,
        label: dimension.label,
        previous: Number(previous.score),
        current: Number(dimension.score),
        delta: Number(dimension.score) - Number(previous.score),
      };
    })
    .filter(Boolean);

  const audioTimeline = report.audio_analysis?.timeline || [];
  const duration =
    Number(report.videoMetrics?.raw_duration) ||
    audioTimeline.reduce((max, segment) => Math.max(max, Number(segment.end) || 0), 0);
  const speechSeconds = audioTimeline.reduce(
    (sum, segment) => sum + Math.max(0, Number(segment.end) - Number(segment.start)),
    0
  );
  const teacherSeconds = audioTimeline
    .filter((segment) => String(segment.speaker || "").toLowerCase().includes("teacher"))
    .reduce((sum, segment) => sum + Math.max(0, Number(segment.end) - Number(segment.start)), 0);
  const studentSeconds = audioTimeline
    .filter((segment) => String(segment.speaker || "").toLowerCase().includes("student"))
    .reduce((sum, segment) => sum + Math.max(0, Number(segment.end) - Number(segment.start)), 0);
  const silenceSeconds = Math.max(0, duration - speechSeconds);
  const talkMetrics =
    duration > 0
      ? {
          teacher: Math.min(100, Math.max(0, Math.round((teacherSeconds / duration) * 100))),
          student: Math.min(100, Math.max(0, Math.round((studentSeconds / duration) * 100))),
          silence: Math.min(100, Math.max(0, Math.round((silenceSeconds / duration) * 100))),
        }
      : null;

  const audioMetrics = report.audio_analysis?.metrics || {};
  const audioSummaryCards = [
    {
      label: "Clarity",
      value:
        audioMetrics.teacher_clarity ??
        (report.metrics?.clarity_score
          ? Math.round(Number(report.metrics.clarity_score) / 10)
          : null),
      suffix: "/10",
    },
    {
      label: "Engagement",
      value:
        audioMetrics.student_engagement ??
        (report.metrics?.student_engagement
          ? Math.round(Number(report.metrics.student_engagement) / 10)
          : null),
      suffix: "/10",
    },
    audioMetrics.interaction_quality !== null &&
    audioMetrics.interaction_quality !== undefined
      ? { label: "Interaction", value: audioMetrics.interaction_quality, suffix: "/10" }
      : { label: "Student talk", value: talkMetrics?.student ?? null, suffix: "%" },
  ];

  const timelineChunks = workspace?.chunks || [];
  const evidenceChunkIds = new Set(
    (report.aiCoach?.dimensions || []).flatMap((dimension) =>
      (dimension.evidence || []).map((evidence) => evidence.chunkId)
    )
  );
  const suggestedAction = report.aiCoach?.coaching?.[0] || null;

  return (
    <div className="page page-glow">
      <Navbar userRole={userRole} />
      <main className="container-page pb-16">
        <div className="flex flex-wrap items-center justify-between gap-3 pt-8 print:hidden">
          <button
            type="button"
            onClick={() => navigate(`/insights?teacher=${teacherId}`)}
            className="btn btn-ghost"
          >
            <ArrowLeft className="h-4 w-4" /> Back to instructor
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={handleCopy} className="btn btn-secondary">
              {copied ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copied" : "Copy link"}
            </button>
            <button type="button" onClick={handleDownload} className="btn btn-secondary">
              <Download className="h-4 w-4" /> JSON
            </button>
            <button type="button" onClick={() => window.print()} className="btn btn-secondary">
              <Printer className="h-4 w-4" /> Print / PDF
            </button>
            {canDelete ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="btn btn-danger"
              >
                {deleting ? <Spinner /> : <Trash2 className="h-4 w-4" />} Delete
              </button>
            ) : null}
          </div>
        </div>

        {error ? (
          <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </p>
        ) : null}

        <div className="mt-4 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-base font-black text-white dark:bg-white dark:text-slate-900">
              {(report.teacherName || "AI").slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="eyebrow">Evaluation report</span>
                <StatusPill tone={report.demo ? "amber" : "teal"}>
                  <Sparkles className="h-3 w-3" /> {report.demo ? "Demo report" : "AI report"}
                </StatusPill>
              </div>
              <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-900 dark:text-white">
                {report.subject || "Classroom session"}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1">
                  <GraduationCap className="h-4 w-4" /> {report.teacherName || "Instructor"}
                </span>
                <span className="flex items-center gap-1">
                  <CalendarDays className="h-4 w-4" /> {formatDate(report.timestamp)}
                </span>
                <span>By {report.analyzedBy || "System"}</span>
              </p>
            </div>
          </div>
          <ScoreRing
            value={report.overall_rating}
            max={5}
            size={136}
            label="Overall rating"
            sublabel="Multimodal evaluation"
          />
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div className="card p-6">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {reportMetrics.map((metric) => (
                  <div key={metric.label} className="card-muted p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {metric.label}
                    </p>
                    <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                      {metric.value ?? "—"}
                      {metric.value !== undefined && metric.value !== null ? (
                        <span className="text-sm text-slate-400">/100</span>
                      ) : null}
                    </p>
                    <ProgressBar value={Number(metric.value) || 0} tone={metric.tone} className="mt-2" />
                  </div>
                ))}
              </div>
              {report.improvement_percentage !== undefined ? (
                <div className="mt-5">
                  <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <span>Improvement potential</span>
                    <span>{report.improvement_percentage}%</span>
                  </div>
                  <ProgressBar value={report.improvement_percentage} tone="teal" />
                </div>
              ) : null}
            </div>

            {hasVideo ? (
              <Section icon={ScanFace} title="Video visual summary" tone="sky">
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {safeText(report.video_analysis?.visual_summary, "No visual summary available.")}
                </p>
                {report.video_analysis?.rubric_breakdown ? (
                  <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
                    {report.video_analysis.rubric_breakdown}
                  </p>
                ) : null}
              </Section>
            ) : null}

            <Section icon={Brain} title="Qualitative analysis" tone="violet">
              <div className="space-y-4">
                <TextBlock label="Timeline narrative" value={report.timeline_narrative} />
                <TextBlock label="Areas to improve" value={metrics["Areas to Improve"]} tone="rose" />
                <TextBlock label="Ways to improve" value={metrics["Way to improve"]} tone="teal" />
              </div>
              {report.text_analysis ? (
                <div className="mt-5 grid gap-3 border-t border-slate-200 pt-5 sm:grid-cols-2 dark:border-slate-800">
                  {[
                    ["Student doubts", report.text_analysis.semantic_parsing],
                    ["Examples", report.text_analysis.suitable_examples],
                    ["Simplification", report.text_analysis.content_simplification],
                    ["Doubt resolution", report.text_analysis.doubt_resolution_quality],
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
            </Section>

            {report.audio_analysis?.timeline?.length ? (
              <Section icon={Mic2} title="Audio interaction timeline" tone="teal">
                <div className="space-y-2">
                  {report.audio_analysis.timeline.slice(0, 10).map((segment, index) => (
                    <div
                      key={`${segment.start}-${index}`}
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                    >
                      <span className="flex items-center gap-1 font-mono font-semibold text-slate-500 dark:text-slate-400">
                        <Clock3 className="h-3 w-3" /> {formatClock(segment.start)} –{" "}
                        {formatClock(segment.end)}
                      </span>
                      <StatusPill tone="slate">{segment.speaker || "Teacher"}</StatusPill>
                      <span className="font-semibold capitalize text-slate-700 dark:text-slate-200">
                        {segment.emotion || "Engaged"}
                      </span>
                      <span className="w-full text-slate-500 dark:text-slate-400">
                        {segment.content || ""}
                      </span>
                    </div>
                  ))}
                </div>
              </Section>
            ) : null}
          </div>

          <div className="space-y-6">
            <Section icon={BookOpen} title="Syllabus comparison" tone="amber">
              {report.syllabus_coverage ? (
                <>
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/50">
                    <span className="font-semibold text-slate-500 dark:text-slate-400">Match score</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {report.syllabus_coverage.score ?? "—"}%
                    </span>
                  </div>
                  <div className="mt-4">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                      <ListChecks className="h-3.5 w-3.5" /> Covered
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(report.syllabus_coverage.covered_topics || []).map((topic, index) => (
                        <span
                          key={`${topic}-${index}`}
                          className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-300"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="mt-4">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                      <Target className="h-3.5 w-3.5" /> Missing
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(report.syllabus_coverage.missing_topics || []).length ? (
                        report.syllabus_coverage.missing_topics.map((topic, index) => (
                          <span
                            key={`${topic}-${index}`}
                            className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                          >
                            {topic}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                          Nothing missing
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {safeText(report.syllabus_coverage.summary, "")}
                  </p>
                </>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No syllabus reference was supplied.
                </p>
              )}
            </Section>

            <Section icon={MessageCircle} title="Audio summary" tone="sky">
              {report.audio_analysis ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    {audioSummaryCards.map((card) => (
                      <div key={card.label} className="card-muted p-2 text-center">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {card.label}
                        </p>
                        <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                          {card.value === null || card.value === undefined ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <>
                              {card.value}
                              <span className="text-[10px] text-slate-400">{card.suffix}</span>
                            </>
                          )}
                        </p>
                      </div>
                    ))}
                  </div>
                  <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {safeText(
                      report.audio_analysis.summary || report.audio_analysis.interaction_summary,
                      "No audio summary."
                    )}
                  </p>
                  {report.audio_analysis.feedback ? (
                    <p className="rounded-xl border-l-4 border-teal-400 bg-teal-50 px-3 py-2 text-xs leading-relaxed text-teal-900 dark:bg-teal-500/10 dark:text-teal-200">
                      {report.audio_analysis.feedback}
                    </p>
                  ) : null}
                </div>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">No audio analysis stored.</p>
              )}
            </Section>

            {report.transcript_excerpt ? (
              <Section icon={Star} title="Transcript excerpt" tone="amber">
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  “{report.transcript_excerpt}”
                </p>
              </Section>
            ) : null}
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="card p-6">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Flag className="h-4 w-4 text-teal-600 dark:text-teal-300" /> This week&apos;s teaching goal
            </h2>
            {activeGoal ? (
              <div className="mt-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                  {activeGoal.label || activeGoal.dimension}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {activeGoal.action}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="card-muted p-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Baseline
                    </p>
                    <p className="mt-1 text-lg font-black text-slate-900 dark:text-white">
                      {activeGoal.baselineScore ?? "—"}
                    </p>
                  </div>
                  <div className="card-muted p-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Current
                    </p>
                    <p className="mt-1 text-lg font-black text-slate-900 dark:text-white">
                      {activeDimension?.score ?? "—"}
                    </p>
                  </div>
                  <div className="card-muted p-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Target
                    </p>
                    <p className="mt-1 text-lg font-black text-slate-900 dark:text-white">
                      {activeGoal.targetScore}
                    </p>
                  </div>
                </div>
                {goalDelta !== null ? (
                  <p
                    className={cn(
                      "mt-3 rounded-lg px-3 py-2 text-xs font-bold",
                      goalDelta > 0
                        ? "bg-teal-50 text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                        : "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
                    )}
                  >
                    {goalDelta > 0 ? "Improved by" : "Change of"} {goalDelta > 0 ? `+${goalDelta}` : goalDelta} points since baseline.
                  </p>
                ) : activeGoal.reportId === report.id ? (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    This report is the baseline. Re-record after 1–2 weeks to measure progress.
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={() => completeGoal(activeGoal.id)}
                  disabled={goalBusy}
                  className="btn btn-secondary mt-4 w-full py-2 text-xs"
                >
                  {goalBusy ? <Spinner /> : <CheckCircle2 className="h-3.5 w-3.5" />} Mark goal complete
                </button>
              </div>
            ) : suggestedAction ? (
              <div className="mt-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                  Suggested focus · {suggestedAction.label || suggestedAction.dimension}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {suggestedAction.action}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setCoachingGoal({
                      ...suggestedAction,
                      baselineScore: (report.aiCoach?.dimensions || []).find(
                        (dimension) => dimension.id === suggestedAction.dimension
                      )?.score,
                    })
                  }
                  disabled={goalBusy || !isUserLoggedIn}
                  className="btn btn-primary mt-4 w-full py-2 text-xs"
                >
                  {goalBusy ? <Spinner /> : <Flag className="h-3.5 w-3.5" />} Set as this week&apos;s goal
                </button>
                {!isUserLoggedIn ? (
                  <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                    Sign in to save a coaching goal.
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                Run the grounded coach to get one evidence-backed goal for this lesson.
              </p>
            )}
            {goalMessage ? (
              <p className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {goalMessage}
              </p>
            ) : null}
          </div>

          <div className="card p-6 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Activity className="h-4 w-4 text-sky-600 dark:text-sky-400" /> Lesson evidence
              </h2>
              <StatusPill tone="slate">Audio + visual + transcript</StatusPill>
            </div>

            {talkMetrics ? (
              <div className="mt-4 grid grid-cols-3 gap-2">
                {[
                  ["Teacher talk", talkMetrics.teacher, "teal"],
                  ["Student talk", talkMetrics.student, "sky"],
                  ["Silence", talkMetrics.silence, "slate"],
                ].map(([label, value, tone]) => (
                  <div key={label} className="card-muted p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {label}
                    </p>
                    <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{value}%</p>
                    <ProgressBar value={value} tone={tone} className="mt-2" />
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 rounded-xl bg-slate-50 px-3 py-3 text-xs text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
                Speaker-labelled audio timeline is not available for this lesson. Use the transcript evidence below.
              </p>
            )}

            <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Previous lesson comparison
                </h3>
                {workspace?.previous ? (
                  <StatusPill tone="slate">{workspace.previous.subject || "Previous lesson"}</StatusPill>
                ) : null}
              </div>
              {comparison.length ? (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {comparison.map((item) => (
                    <div key={item.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">{item.label}</span>
                        <span
                          className={cn(
                            "font-bold",
                            item.delta > 0
                              ? "text-teal-700 dark:text-teal-300"
                              : item.delta < 0
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-slate-500 dark:text-slate-400"
                          )}
                        >
                          {item.delta > 0 ? `+${item.delta}` : item.delta}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Previous {item.previous}</span>
                        <ArrowRight className="h-3 w-3" />
                        <span>Current {item.current}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  This is the baseline lesson. After the next recording, the same dimensions will be compared here.
                </p>
              )}
            </div>
          </div>
        </div>

        <VoiceCoach report={report} />

        <section className="card mt-6 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Activity className="h-4 w-4 text-violet-600 dark:text-violet-400" /> Unified lesson timeline
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Transcript and classroom events in one place. Teal rows are cited as evidence by the coach.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusPill tone="slate">{timelineChunks.length} chunks</StatusPill>
              {isUserLoggedIn && !workspace ? <Spinner className="h-4 w-4 text-slate-400" /> : null}
            </div>
          </div>

          {timelineChunks.length ? (
            <div className="mt-4 max-h-[520px] space-y-2 overflow-y-auto pr-1">
              {timelineChunks.slice(0, 80).map((chunk) => {
                const isEvidence = evidenceChunkIds.has(chunk.id);
                return (
                  <div
                    key={chunk.id}
                    className={cn(
                      "flex gap-3 rounded-xl border p-3",
                      isEvidence
                        ? "border-teal-300 bg-teal-50/60 dark:border-teal-500/40 dark:bg-teal-500/10"
                        : "border-slate-200 dark:border-slate-800"
                    )}
                  >
                    <span className="w-24 shrink-0 font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      {timeLabel(chunk.startSec)}–{timeLabel(chunk.endSec)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill tone={chunk.sourceType === "event" ? "sky" : "slate"}>
                          {chunk.sourceType}
                        </StatusPill>
                        {chunk.speaker ? (
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            {chunk.speaker}
                          </span>
                        ) : null}
                        {isEvidence ? <StatusPill tone="teal">Evidence</StatusPill> : null}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {chunk.content}
                      </p>
                    </div>
                  </div>
                );
              })}
              {timelineChunks.length > 80 ? (
                <p className="text-center text-xs text-slate-400">
                  Showing the first 80 of {timelineChunks.length} chunks.
                </p>
              ) : null}
            </div>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              {isUserLoggedIn
                ? "No indexed timeline yet. Run the grounded coach to index this transcript."
                : "Sign in to load the full transcript and event timeline."}
            </p>
          )}
        </section>

        <section className="card mt-6 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Lightbulb className="h-4 w-4 text-amber-500" /> Explain it simply
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Feynman-style teach-back: explain today&apos;s concept as if the student is 12 years old.
              </p>
            </div>
            <StatusPill tone="amber">Local practice check</StatusPill>
          </div>
          <textarea
            value={explanation}
            onChange={(event) => {
              setExplanation(event.target.value);
              setFeynman(null);
            }}
            placeholder="Example: Think of photosynthesis like a kitchen. Sunlight is the stove, water and carbon dioxide are the ingredients, and glucose is the meal the plant makes..."
            className="textarea mt-4 h-28"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Aim for 100 words, short sentences, and one concrete example.
            </p>
            <button
              type="button"
              onClick={runFeynmanCheck}
              disabled={explanation.trim().split(/\s+/).length < 12}
              className="btn btn-primary py-2"
            >
              <Lightbulb className="h-4 w-4" /> Check explanation
            </button>
          </div>
          {feynman ? (
            <div className="mt-4 grid gap-3 lg:grid-cols-[auto,1fr]">
              <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
                <span className="text-3xl font-black text-amber-700 dark:text-amber-300">{feynman.score}</span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    Clarity score
                  </p>
                  <p className="text-[11px] text-amber-800/70 dark:text-amber-200/70">
                    {feynman.averageSentence} words / sentence
                  </p>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Feedback
                </p>
                <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {feynman.feedback.map((item) => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
                <p className="mt-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Ask yourself next
                </p>
                <ul className="mt-1 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {feynman.questions.map((question) => (
                    <li key={question}>• {question}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </section>

        {report.aiCoach ? (
          <section className="card mt-6 border-teal-200 p-6 dark:border-teal-500/30">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Sparkles className="h-4 w-4 text-teal-600 dark:text-teal-300" /> Evidence-grounded coach
                  </h2>
                  <StatusPill tone={report.aiCoach.mode === "gemini" ? "teal" : "amber"}>
                    {report.aiCoach.mode === "gemini" ? "Gemini" : "Rule-based baseline"}
                  </StatusPill>
                  <StatusPill tone="slate">{report.aiCoach.rubricVersion}</StatusPill>
                </div>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {report.aiCoach.summary}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatusPill tone="teal">
                  {Math.round((report.aiCoach.confidence || 0) * 100)}% confidence
                </StatusPill>
                <StatusPill tone="sky">
                  {Math.round((report.aiCoach.grounding?.coverage || 0) * 100)}% evidence coverage
                </StatusPill>
                <StatusPill tone="amber">
                  {Math.round((report.aiCoach.grounding?.citationPrecision || 0) * 100)}% citation
                  precision
                </StatusPill>
                {isBackendEnabled && isUserLoggedIn ? (
                  <button
                    type="button"
                    onClick={runGroundedCoach}
                    disabled={coachBusy}
                    className="btn btn-secondary px-3 py-1.5 text-xs"
                  >
                    {coachBusy ? <Spinner /> : <Wand2 className="h-3.5 w-3.5" />} Re-run
                  </button>
                ) : null}
              </div>
            </div>

            {coachError ? (
              <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {coachError}
              </p>
            ) : null}

            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              {report.aiCoach.dimensions?.map((dimension) => (
                <div
                  key={dimension.id}
                  className={cn(
                    "rounded-xl border p-4",
                    dimension.insufficient
                      ? "border-amber-200 bg-amber-50/50 dark:border-amber-500/30 dark:bg-amber-500/5"
                      : "border-slate-200 dark:border-slate-800"
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {dimension.label}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Confidence {Math.round((dimension.confidence || 0) * 100)}%
                      </p>
                    </div>
                    <span
                      className={cn(
                        "rounded-lg px-2.5 py-1 text-sm font-black",
                        dimension.insufficient
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                          : "bg-teal-50 text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                      )}
                    >
                      {dimension.insufficient || dimension.score === null
                        ? "N/A"
                        : `${dimension.score}/5`}
                    </span>
                  </div>
                  <ProgressBar
                    value={(dimension.confidence || 0) * 100}
                    tone={dimension.insufficient ? "amber" : "teal"}
                    className="mt-3"
                  />
                  <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {dimension.explanation}
                  </p>
                  {dimension.weakEvidence ? (
                    <p className="mt-2 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      ⚠ Weak or insufficient evidence for this dimension.
                    </p>
                  ) : null}

                  <div className="mt-3 space-y-2">
                    {(dimension.evidence || []).slice(0, 3).map((evidence, index) => (
                      <div
                        key={`${dimension.id}-${evidence.chunkId}-${index}`}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/50"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                          <span className="flex items-center gap-1 font-mono">
                            <Clock3 className="h-3 w-3" /> {timeLabel(evidence.startSec)} –{" "}
                            {timeLabel(evidence.endSec)}
                          </span>
                          <StatusPill tone={evidence.supported ? "teal" : "amber"}>
                            {evidence.supported ? "Verified" : "Unverified"}
                          </StatusPill>
                          <span>{evidence.sourceType}</span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                          “{evidence.quote}”
                        </p>
                      </div>
                    ))}
                    {!dimension.evidence?.length ? (
                      <p className="text-xs text-slate-400">No evidence citations returned.</p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            {report.aiCoach.coaching?.length ? (
              <div className="mt-6">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Coaching plan
                </h3>
                <div className="mt-3 grid gap-3 lg:grid-cols-3">
                  {report.aiCoach.coaching.map((action) => (
                    <div key={`${action.priority}-${action.dimension}`} className="card-muted p-4">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                        Priority {action.priority} · {action.label || action.dimension}
                      </p>
                      <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{action.action}</p>
                      <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                        {action.research_basis}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {report.aiCoach.trace?.length ? (
              <details className="mt-6 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <summary className="cursor-pointer text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  LangGraph trace · {report.aiCoach.trace.length} nodes
                </summary>
                <div className="mt-3 flex flex-wrap gap-2">
                  {report.aiCoach.trace.map((step, index) => (
                    <span
                      key={`${step.node}-${index}`}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300"
                    >
                      {step.node} · {step.durationMs}ms
                    </span>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={loadTraceDetails}
                    disabled={traceBusy || !report.aiRunId || !isUserLoggedIn}
                    className="btn btn-secondary px-3 py-1.5 text-xs"
                  >
                    {traceBusy ? <Spinner /> : <Brain className="h-3.5 w-3.5" />} Load step details
                  </button>
                  {traceError ? (
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {traceError}
                    </span>
                  ) : null}
                </div>
                {traceDetails ? (
                  <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="min-w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Node</th>
                          <th className="px-3 py-2 font-semibold">Status</th>
                          <th className="px-3 py-2 font-semibold">Duration</th>
                          <th className="px-3 py-2 font-semibold">Output summary</th>
                        </tr>
                      </thead>
                      <tbody>
                        {traceDetails.steps?.map((step, index) => (
                          <tr key={`${step.node}-${index}`} className="border-t border-slate-200 dark:border-slate-800">
                            <td className="px-3 py-2 font-mono font-semibold text-slate-700 dark:text-slate-200">
                              {step.node}
                            </td>
                            <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{step.status}</td>
                            <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                              {step.duration_ms}ms
                            </td>
                            <td className="max-w-md truncate px-3 py-2 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              {step.error || JSON.stringify(step.output || {}).slice(0, 160)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </details>
            ) : null}

            <p className="mt-4 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              {report.aiCoach.disclaimer}
            </p>
          </section>
        ) : report.hasTranscript && isBackendEnabled ? (
          <section className="card mt-6 border-dashed border-teal-300 p-6 dark:border-teal-500/40">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Wand2 className="h-4 w-4 text-teal-600 dark:text-teal-300" /> Run evidence-grounded coach
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Retrieve transcript and rubric evidence, verify citations, and build a grounded coaching plan.
                </p>
              </div>
              <button
                type="button"
                onClick={runGroundedCoach}
                disabled={coachBusy || !isUserLoggedIn}
                className="btn btn-primary"
              >
                {coachBusy ? <Spinner /> : <Wand2 className="h-4 w-4" />}
                {isUserLoggedIn ? "Generate grounded coach" : "Sign in to run"}
              </button>
            </div>
            {coachError ? (
              <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {coachError}
              </p>
            ) : null}
          </section>
        ) : null}
      </main>
      <AppFooter />
    </div>
  );
};

export default ReportDetail;

