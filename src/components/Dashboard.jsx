import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  CalendarDays,
  FileText,
  GraduationCap,
  Sparkles,
  Star,
  TrendingUp,
  Users,
} from "lucide-react";
import Navbar, { AppFooter } from "./layout/Navbar";
import { useFirebase } from "../context/Firebase";
import { getMyReports, getStats } from "../services/db";
import { coachApi, isBackendEnabled } from "../lib/api";
import { formatDate, safeText } from "../lib/format";
import {
  EmptyState,
  MetricCard,
  PageHeader,
  ProgressBar,
  ScoreRing,
  Spinner,
  StatusPill,
} from "./ui/Primitives";

const formatScore = (value) => (Number(value) ? Number(value).toFixed(1) : "—");

const Dashboard = ({ userRole }) => {
  const navigate = useNavigate();
  const { isUserLoggedIn } = useFirebase();
  const [stats, setStats] = useState(null);
  const [myReports, setMyReports] = useState([]);
  const [aiStatus, setAiStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [myLoading, setMyLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await getStats();
        if (active) {
          setStats(data);
          setError("");
        }
      } catch (err) {
        if (active) setError(err.message || "Could not load analytics.");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    const timer = setInterval(load, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!isUserLoggedIn) {
      setMyReports([]);
      return undefined;
    }
    let active = true;
    setMyLoading(true);
    getMyReports()
      .then((reports) => {
        if (active) setMyReports(reports);
      })
      .catch(() => {
        if (active) setMyReports([]);
      })
      .finally(() => {
        if (active) setMyLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isUserLoggedIn]);

  useEffect(() => {
    if (!isBackendEnabled) return undefined;
    let active = true;
    coachApi
      .status()
      .then((data) => {
        if (active) setAiStatus(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const trend = stats?.trend || [];
  const maxTrend = Math.max(1, ...trend.map((item) => item.count));
  const distribution = stats?.ratingDistribution || [];
  const totalReviews = distribution.reduce((sum, item) => sum + item.count, 0) || 1;

  return (
    <div className="page page-glow">
      <Navbar userRole={userRole} />
      <main className="container-page pb-16">
        <PageHeader
          eyebrow="Dashboard"
          title="Teaching quality at a glance"
          description="Track instructor ratings, evaluation activity and the reports that need attention — all in one place."
          actions={
            <>
              <button type="button" onClick={() => navigate("/textanalysis")} className="btn btn-primary">
                <BookOpenCheck className="h-4 w-4" /> New evaluation
              </button>
              <button type="button" onClick={() => navigate("/insights")} className="btn btn-secondary">
                <Users className="h-4 w-4" /> Instructors
              </button>
            </>
          }
        />

        {error ? (
          <p className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </p>
        ) : null}

        {loading ? (
          <div className="flex items-center justify-center gap-3 py-24 text-sm text-slate-500 dark:text-slate-400">
            <Spinner className="h-5 w-5" /> Loading analytics…
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard
                label="Instructors"
                value={stats?.counts?.teachers ?? 0}
                hint="Profiles being tracked"
                tone="teal"
              />
              <MetricCard
                label="Student reviews"
                value={stats?.counts?.reviews ?? 0}
                hint="Student reviews"
                tone="sky"
              />
              <MetricCard
                label="Evaluations"
                value={stats?.counts?.reports ?? 0}
                hint="AI reports generated"
                tone="violet"
              />
              <MetricCard
                label="Average rating"
                value={formatScore(stats?.averageRating)}
                suffix="/5"
                hint="Across rated instructors"
                tone="amber"
              />
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-3">
              <div className="card p-6 lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                      <TrendingUp className="h-4 w-4 text-teal-600 dark:text-teal-300" /> Evaluation
                      activity
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Reports generated in the last 7 days
                    </p>
                  </div>
                  <StatusPill tone="teal">
                    <CalendarDays className="h-3.5 w-3.5" /> Last 7 days
                  </StatusPill>
                </div>

                <div className="mt-6 flex h-44 items-end gap-3">
                  {trend.map((item) => (
                    <div key={item.label} className="flex flex-1 flex-col items-center gap-2">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        {item.count}
                      </span>
                      <div className="flex h-32 w-full items-end rounded-lg bg-slate-100 dark:bg-slate-800/70">
                        <div
                          className="w-full rounded-lg bg-gradient-to-t from-teal-600 to-teal-400 transition-all duration-500 dark:from-teal-500 dark:to-teal-300"
                          style={{ height: `${Math.max(8, (item.count / maxTrend) * 100)}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {item.label}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-8 border-t border-slate-200 pt-6 dark:border-slate-800">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Star className="h-4 w-4 text-amber-500" /> Rating distribution
                  </h3>
                  <div className="mt-4 space-y-3">
                    {distribution.map((item) => (
                      <div key={item.rating} className="flex items-center gap-3">
                        <span className="w-10 text-xs font-bold text-slate-500 dark:text-slate-400">
                          {item.rating} ★
                        </span>
                        <ProgressBar
                          value={(item.count / totalReviews) * 100}
                          tone="amber"
                          className="flex-1"
                        />
                        <span className="w-8 text-right text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {item.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="card p-6">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <GraduationCap className="h-4 w-4 text-teal-600 dark:text-teal-300" /> Top instructors
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Ranked by student rating
                </p>
                <div className="mt-4 space-y-3">
                  {stats?.topTeachers?.length ? (
                    stats.topTeachers.map((teacher, index) => (
                      <button
                        key={teacher.id}
                        type="button"
                        onClick={() => navigate(`/insights?teacher=${teacher.id}`)}
                        className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-teal-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-teal-500/40 dark:hover:bg-slate-800/50"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {teacher.name}
                          </span>
                          <span className="block text-xs text-slate-500 dark:text-slate-400">
                            {teacher.subject} · {teacher.ratingCount || 0} reviews
                          </span>
                        </span>
                        <span className="flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400">
                          <Star className="h-3.5 w-3.5 fill-current" />
                          {formatScore(teacher.rating)}
                        </span>
                      </button>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500 dark:text-slate-400">No instructors yet.</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/insights")}
                  className="btn btn-secondary mt-5 w-full"
                >
                  View all instructors <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <div className="card p-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <FileText className="h-4 w-4 text-violet-600 dark:text-violet-400" /> Recent
                    evaluations
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigate("/insights")}
                    className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-300"
                  >
                    View insights
                  </button>
                </div>
                <div className="mt-4 space-y-2">
                  {stats?.recentReports?.length ? (
                    stats.recentReports.map((report) => (
                      <button
                        key={report.id}
                        type="button"
                        onClick={() => navigate(`/reports/${report.teacherId}/${report.id}`)}
                        className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-teal-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-teal-500/40 dark:hover:bg-slate-800/50"
                      >
                        <ScoreRing
                          value={report.overall_rating}
                          max={5}
                          size={48}
                          stroke={5}
                          tone="stroke-teal-500 dark:stroke-teal-300"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {safeText(report.subject, "Classroom session")}
                          </span>
                          <span className="block text-xs text-slate-500 dark:text-slate-400">
                            {report.teacherName || "Instructor"} · {formatDate(report.timestamp)}
                          </span>
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                      </button>
                    ))
                  ) : (
                    <EmptyState
                      icon={BarChart3}
                      title="No evaluations yet"
                      description="Upload a recording to generate the first report."
                      action={
                        <button
                          type="button"
                          onClick={() => navigate("/textanalysis")}
                          className="btn btn-primary"
                        >
                          Start evaluation
                        </button>
                      }
                    />
                  )}
                </div>
              </div>

              <div className="card p-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <BarChart3 className="h-4 w-4 text-sky-600 dark:text-sky-400" /> My evaluations
                  </h2>
                  {myLoading ? <Spinner className="h-4 w-4 text-slate-400" /> : null}
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Reports you created while signed in
                </p>
                <div className="mt-4 space-y-2">
                  {!isUserLoggedIn ? (
                    <EmptyState
                      icon={Users}
                      title="Sign in to track your reports"
                      description="Your evaluation history is linked to your PostgreSQL account."
                      action={
                        <button type="button" onClick={() => navigate("/login")} className="btn btn-primary">
                          Sign in
                        </button>
                      }
                    />
                  ) : myReports.length ? (
                    myReports.slice(0, 6).map((report) => (
                      <button
                        key={report.id}
                        type="button"
                        onClick={() => navigate(`/reports/${report.teacherId}/${report.id}`)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-teal-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-teal-500/40 dark:hover:bg-slate-800/50"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {safeText(report.subject, "Classroom session")}
                          </span>
                          <span className="block text-xs text-slate-500 dark:text-slate-400">
                            {report.teacherName || "Instructor"} · {formatDate(report.timestamp)}
                          </span>
                        </span>
                        <span className="text-sm font-bold text-teal-700 dark:text-teal-300">
                          {formatScore(report.overall_rating)} / 5
                        </span>
                      </button>
                    ))
                  ) : myLoading ? null : (
                    <EmptyState
                      icon={FileText}
                      title="No reports yet"
                      description="Your next evaluation will appear here."
                      action={
                        <button
                          type="button"
                          onClick={() => navigate("/textanalysis")}
                          className="btn btn-primary"
                        >
                          Create report
                        </button>
                      }
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="card mt-6 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Sparkles className="h-4 w-4 text-teal-600 dark:text-teal-300" /> Evidence-grounded coach
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Hybrid retrieval + LangGraph verification. Every rubric score is backed by retrieved evidence.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <StatusPill tone={aiStatus?.mode === "gemini" ? "teal" : "amber"}>
                    {aiStatus?.mode === "gemini" ? "Gemini" : "Rule-based fallback"}
                  </StatusPill>
                  <StatusPill tone="slate">
                    {aiStatus?.embedding?.mode === "gemini" ? "Gemini embeddings" : "Local hash embeddings"}
                  </StatusPill>
                </div>
              </div>

              {aiStatus ? (
                <>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <MetricCard
                      label="Grounded runs"
                      value={aiStatus.completedRuns}
                      hint="Completed coach executions"
                      tone="teal"
                    />
                    <MetricCard
                      label="Indexed chunks"
                      value={aiStatus.chunks}
                      hint="Transcript + event evidence"
                      tone="sky"
                    />
                    <MetricCard
                      label="Recall@5"
                      value={
                        aiStatus.latestEval?.metrics?.recallAt5 !== undefined
                          ? Math.round(aiStatus.latestEval.metrics.recallAt5 * 100)
                          : "—"
                      }
                      suffix="%"
                      hint={aiStatus.latestEval?.dataset || "Run npm run eval:rag"}
                      tone="violet"
                    />
                    <MetricCard
                      label="Citation precision"
                      value={
                        aiStatus.latestEval?.metrics?.avgCitationPrecision !== undefined
                          ? Math.round(aiStatus.latestEval.metrics.avgCitationPrecision * 100)
                          : "—"
                      }
                      suffix="%"
                      hint="Verified citations"
                      tone="amber"
                    />
                  </div>
                  <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
                    Benchmark: 5 hand-labelled classroom cases / 27 dimension queries. Metrics are measured on a
                    small synthetic set, not a claim of classroom-wide validity.
                  </p>
                </>
              ) : (
                <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                  AI status unavailable. Start the API to inspect the grounded coach.
                </p>
              )}
            </div>
          </>
        )}
      </main>
      <AppFooter />
    </div>
  );
};

export default Dashboard;
