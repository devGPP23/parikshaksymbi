import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  BarChart3,
  BookOpen,
  Brain,
  FileText,
  MessageSquare,
  Search,
  Star,
  Trash2,
  Users,
  X,
} from "lucide-react";
import Navbar, { AppFooter } from "./layout/Navbar";
import { useFirebase } from "../context/Firebase";
import {
  addReview,
  deleteReview,
  subscribeReports,
  subscribeReviews,
  subscribeTeachers,
} from "../services/db";
import { formatDate, initials, safeText } from "../lib/format";
import {
  EmptyState,
  MetricCard,
  PageHeader,
  ScoreRing,
  Spinner,
  StatusPill,
  cn,
} from "./ui/Primitives";

const ratingText = (rating) => {
  const value = Number(rating) || 0;
  if (!value) return "New";
  return value.toFixed(1);
};

const Stars = ({ value, onChange, size = "text-2xl" }) => (
  <div className="flex items-center gap-1">
    {[1, 2, 3, 4, 5].map((star) => (
      <button
        key={star}
        type="button"
        onClick={() => onChange?.(star)}
        disabled={!onChange}
        className={cn(
          size,
          "transition",
          onChange ? "hover:scale-110" : "cursor-default",
          (Number(value) || 0) >= star
            ? "text-amber-500"
            : "text-slate-300 dark:text-slate-700"
        )}
        aria-label={`${star} star`}
      >
        ★
      </button>
    ))}
  </div>
);

const Insights = ({ userRole }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isUserLoggedIn, currentUser } = useFirebase();

  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState("rating-desc");
  const [topicFilter, setTopicFilter] = useState("all");
  const [error, setError] = useState("");

  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [modalTab, setModalTab] = useState("reviews");
  const [reviews, setReviews] = useState([]);
  const [reports, setReports] = useState([]);
  const [ratingValue, setRatingValue] = useState(5);
  const [feedbackText, setFeedbackText] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeTeachers(
      (data) => {
        setTeachers(data);
        setLoading(false);
      },
      (err) => {
        console.error("Teacher subscription failed:", err);
        setError("Could not load instructors. Check your connection and try again.");
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!selectedTeacher) return undefined;
    setReviews([]);
    setReports([]);
    const unsubscribeReviews = subscribeReviews(selectedTeacher.id, setReviews, (err) =>
      console.error("Review subscription failed:", err)
    );
    const unsubscribeReports = subscribeReports(selectedTeacher.id, setReports, (err) =>
      console.error("Report subscription failed:", err)
    );
    return () => {
      unsubscribeReviews();
      unsubscribeReports();
    };
  }, [selectedTeacher]);

  const openTeacher = (teacher) => {
    setSelectedTeacher(teacher);
    setModalTab("reviews");
    setFeedbackText("");
    setFormError("");
    setRatingValue(5);
  };

  useEffect(() => {
    const teacherParam = searchParams.get("teacher");
    if (!teacherParam || !teachers.length) return;
    const match = teachers.find(
      (teacher) =>
        teacher.id === teacherParam ||
        String(teacher.name || "").toLowerCase() === teacherParam.toLowerCase()
    );
    if (match) openTeacher(match);
  }, [searchParams, teachers]);

  const closeModal = () => {
    setSelectedTeacher(null);
    if (searchParams.has("teacher")) {
      const next = new URLSearchParams(searchParams);
      next.delete("teacher");
      setSearchParams(next, { replace: true });
    }
  };

  const topicOptions = useMemo(() => {
    const topics = new Set();
    teachers.forEach((teacher) => {
      (teacher.topics || []).forEach((topic) => topics.add(topic));
      if (teacher.subject) topics.add(teacher.subject);
    });
    return Array.from(topics).sort((a, b) => a.localeCompare(b));
  }, [teachers]);

  const filteredTeachers = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    let list = term
      ? teachers.filter((teacher) => String(teacher.name || "").toLowerCase().includes(term))
      : [...teachers];

    if (topicFilter !== "all") {
      list = list.filter(
        (teacher) =>
          (teacher.topics || []).includes(topicFilter) || teacher.subject === topicFilter
      );
    }

    return list.sort((a, b) => {
      if (sortBy === "rating-asc") return (Number(a.rating) || 0) - (Number(b.rating) || 0);
      if (sortBy === "name-asc") return String(a.name || "").localeCompare(String(b.name || ""));
      if (sortBy === "reviews-desc")
        return (Number(b.ratingCount) || 0) - (Number(a.ratingCount) || 0);
      return (Number(b.rating) || 0) - (Number(a.rating) || 0);
    });
  }, [teachers, searchTerm, sortBy, topicFilter]);

  const summary = useMemo(() => {
    const rated = teachers.filter((teacher) => Number(teacher.rating) > 0);
    const average = rated.length
      ? rated.reduce((sum, teacher) => sum + Number(teacher.rating), 0) / rated.length
      : 0;
    const reviewCount = teachers.reduce((sum, teacher) => sum + (Number(teacher.ratingCount) || 0), 0);
    return { average, reviewCount };
  }, [teachers]);

  const handleSubmitReview = async () => {
    if (!feedbackText.trim()) {
      setFormError("Please write a short review.");
      return;
    }
    if (!isUserLoggedIn) {
      setFormError("Sign in before submitting a review.");
      return;
    }
    setSubmitting(true);
    setFormError("");
    try {
      await addReview(selectedTeacher.id, {
        rating: ratingValue,
        feedback: feedbackText,
        user: currentUser?.displayName || "Anonymous",
        userEmail: currentUser?.email || "No Email",
        userPhoto: currentUser?.photoURL || null,
      });
      setFeedbackText("");
      setRatingValue(5);
    } catch (err) {
      console.error(err);
      setFormError("Could not save the review. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const canDeleteReview = (review) =>
    isUserLoggedIn &&
    (userRole === "admin" ||
      (review.userId && review.userId === currentUser?.uid) ||
      (review.userEmail && review.userEmail === currentUser?.email));

  const handleDeleteReview = async (review) => {
    if (!canDeleteReview(review)) return;
    const confirmed = window.confirm("Delete this review? This cannot be undone.");
    if (!confirmed) return;
    try {
      await deleteReview(selectedTeacher.id, review.id);
    } catch (err) {
      window.alert(err.message || "Could not delete the review.");
    }
  };

  const liveSelectedTeacher = selectedTeacher
    ? teachers.find((teacher) => teacher.id === selectedTeacher.id) || selectedTeacher
    : null;
  const selectedRating = Number(liveSelectedTeacher?.rating) || 0;

  return (
    <div className="page page-glow">
      <Navbar userRole={userRole} />
      <main className="container-page pb-16">
        <PageHeader
          eyebrow="Instructor insights"
          title="See how teaching is landing"
          description="Browse instructors, read student reviews and open the full AI evaluation history for each teacher."
          actions={
            <button type="button" onClick={() => navigate("/textanalysis")} className="btn btn-primary">
              <BarChart3 className="h-4 w-4" /> New evaluation
            </button>
          }
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <MetricCard label="Instructors" value={teachers.length} hint="Profiles tracked" tone="teal" />
          <MetricCard
            label="Average rating"
            value={summary.average ? summary.average.toFixed(1) : "—"}
            suffix="/5"
            hint="Across rated instructors"
            tone="amber"
          />
          <MetricCard
            label="Student reviews"
            value={summary.reviewCount}
            hint="Collected feedback points"
            tone="sky"
          />
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_200px_200px_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search instructors by name…"
              className="input pl-10"
            />
          </div>
          <select
            value={topicFilter}
            onChange={(event) => setTopicFilter(event.target.value)}
            className="input"
            aria-label="Filter by topic"
          >
            <option value="all">All topics</option>
            {topicOptions.map((topic) => (
              <option key={topic} value={topic}>
                {topic}
              </option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value)}
            className="input"
            aria-label="Sort instructors"
          >
            <option value="rating-desc">Highest rating</option>
            <option value="rating-asc">Lowest rating</option>
            <option value="reviews-desc">Most reviewed</option>
            <option value="name-asc">Name A–Z</option>
          </select>
          <div className="flex items-center sm:col-span-2 lg:col-span-1">
            <StatusPill tone="slate">
              <Users className="h-3.5 w-3.5" /> {filteredTeachers.length} shown
            </StatusPill>
          </div>
        </div>

        {error ? (
          <p className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </p>
        ) : null}

        {loading ? (
          <div className="mt-16 flex items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
            <Spinner className="h-5 w-5" /> Loading instructors…
          </div>
        ) : filteredTeachers.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              icon={Users}
              title="No instructors found"
              description="Try a different search, or run a new evaluation to create an instructor profile."
              action={
                <button type="button" onClick={() => navigate("/textanalysis")} className="btn btn-secondary">
                  New evaluation
                </button>
              }
            />
          </div>
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {filteredTeachers.map((teacher) => {
              const topics = Array.isArray(teacher.topics) ? teacher.topics : [];
              return (
                <article
                  key={teacher.id}
                  className="card group flex flex-col p-5 transition duration-300 hover:-translate-y-1 hover:border-teal-300 hover:shadow-md dark:hover:border-teal-500/40"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-sm font-bold text-white dark:bg-white dark:text-slate-900">
                      {initials(teacher.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-base font-bold text-slate-900 dark:text-white">
                        {teacher.name}
                      </h2>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        {teacher.subject || topics[0] || "General"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                      <Star className="h-3.5 w-3.5 fill-current" />
                      {ratingText(teacher.rating)}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {topics.slice(0, 3).map((topic, index) => (
                      <span
                        key={`${topic}-${index}`}
                        className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-300"
                      >
                        {topic}
                      </span>
                    ))}
                    {topics.length > 3 ? (
                      <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        +{topics.length - 3}
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>{Number(teacher.ratingCount) || 0} reviews</span>
                    <span>Authenticity {teacher.authenticity || 90}%</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => openTeacher(teacher)}
                    className="btn btn-secondary mt-4 w-full py-2.5"
                  >
                    <MessageSquare className="h-4 w-4" /> Reviews & AI reports
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {selectedTeacher ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="card flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-sm font-bold text-white dark:bg-white dark:text-slate-900">
                  {initials(selectedTeacher.name)}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {selectedTeacher.name}
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {selectedTeacher.subject || "General"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex gap-1 border-b border-slate-200 px-5 dark:border-slate-800">
              {[
                { id: "reviews", label: "Student reviews", icon: MessageSquare },
                { id: "analysis", label: "AI evaluation reports", icon: Brain },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setModalTab(tab.id)}
                  className={cn(
                    "flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold transition",
                    modalTab === tab.id
                      ? "border-teal-600 text-teal-700 dark:border-teal-400 dark:text-teal-300"
                      : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  )}
                >
                  <tab.icon className="h-4 w-4" /> {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {modalTab === "reviews" ? (
                <div className="space-y-6">
                  <div className="grid gap-5 rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:grid-cols-[auto,1fr] dark:border-slate-800 dark:bg-slate-950/50">
                    <ScoreRing value={selectedRating} max={5} size={112} label="Average rating" />
                    <div>
                      <div className="flex flex-wrap items-center gap-3">
                        <Stars value={Math.round(selectedRating)} />
                        <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                          {ratingText(liveSelectedTeacher.rating)} / 5
                        </span>
                        <StatusPill tone="slate">{reviews.length} reviews</StatusPill>
                      </div>

                      <div className="mt-4">
                        <label className="label">Your rating</label>
                        <Stars value={ratingValue} onChange={setRatingValue} />
                      </div>
                      <div className="mt-3">
                        <label htmlFor="review-text" className="label">
                          Your review
                        </label>
                        <textarea
                          id="review-text"
                          value={feedbackText}
                          onChange={(event) => setFeedbackText(event.target.value)}
                          placeholder="What worked well? What could be clearer?"
                          className="textarea h-24"
                        />
                      </div>
                      {formError ? (
                        <p className="mt-2 text-xs font-semibold text-rose-600 dark:text-rose-400">
                          {formError}
                        </p>
                      ) : null}
                      <div className="mt-3 flex items-center justify-between gap-3">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {isUserLoggedIn
                            ? `Posting as ${currentUser?.displayName || "you"}`
                            : "Sign in from the account page to review."}
                        </p>
                        <button
                          type="button"
                          onClick={handleSubmitReview}
                          disabled={submitting}
                          className="btn btn-primary py-2.5"
                        >
                          {submitting ? <Spinner /> : <MessageSquare className="h-4 w-4" />} Submit review
                        </button>
                      </div>
                    </div>
                  </div>

                  {reviews.length === 0 ? (
                    <EmptyState
                      icon={MessageSquare}
                      title="No reviews yet"
                      description="Be the first student to leave constructive feedback for this instructor."
                    />
                  ) : (
                    <div className="space-y-3">
                      {reviews.map((review) => (
                        <article
                          key={review.id}
                          className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              {review.userPhoto ? (
                                <img
                                  src={review.userPhoto}
                                  alt=""
                                  className="h-9 w-9 rounded-full object-cover"
                                />
                              ) : (
                                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                  {initials(review.user || "Anonymous")}
                                </span>
                              )}
                              <div>
                                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                  {review.user || "Anonymous"}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {formatDate(review.timestamp)}
                                  {review.classGrade || review.section
                                    ? ` · Class ${review.classGrade || "—"}${review.section ? `-${review.section}` : ""}`
                                    : ""}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusPill tone="amber">
                                <Star className="h-3 w-3 fill-current" /> {Number(review.rating) || 0}
                              </StatusPill>
                              {canDeleteReview(review) ? (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteReview(review)}
                                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                                  aria-label="Delete review"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              ) : null}
                            </div>
                          </div>
                          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                            {review.feedback}
                          </p>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {reports.length === 0 ? (
                    <EmptyState
                      icon={Brain}
                      title="No AI reports yet"
                      description="Run an Upload & Analyse evaluation for this instructor to build the report history."
                      action={
                        <button
                          type="button"
                          onClick={() => {
                            closeModal();
                            navigate("/textanalysis");
                          }}
                          className="btn btn-primary"
                        >
                          Start evaluation
                        </button>
                      }
                    />
                  ) : (
                    reports.map((report) => (
                      <article
                        key={report.id}
                        className="rounded-xl border border-slate-200 p-5 dark:border-slate-800"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                {report.subject || "General analysis"}
                              </h3>
                              {report.demo ? <StatusPill tone="amber">Demo</StatusPill> : null}
                              <StatusPill tone="teal">
                                <Star className="h-3 w-3 fill-current" />
                                {Number(report.overall_rating || 0).toFixed(1)} / 5
                              </StatusPill>
                            </div>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {formatDate(report.timestamp)} · {report.analyzedBy || "System"}
                            </p>
                          </div>
                          {report.metrics?.student_engagement ? (
                            <StatusPill tone="sky">
                              Engagement {report.metrics.student_engagement}%
                            </StatusPill>
                          ) : null}
                        </div>

                        <div className="mt-4 grid gap-3 sm:grid-cols-3">
                          <MetricCard
                            label="Clarity"
                            value={report.metrics?.clarity_score ?? "—"}
                            suffix="/100"
                            tone="sky"
                          />
                          <MetricCard
                            label="Body language"
                            value={report.video_analysis?.body_language_score ?? "—"}
                            suffix="/100"
                            tone="violet"
                          />
                          <MetricCard
                            label="Syllabus"
                            value={report.syllabus_coverage?.score ?? "—"}
                            suffix="%"
                            tone="amber"
                          />
                        </div>

                        <p className="mt-4 rounded-xl border-l-4 border-teal-400 bg-teal-50 px-3 py-2 text-sm leading-relaxed text-teal-900 dark:bg-teal-500/10 dark:text-teal-200">
                          {safeText(
                            report.text_analysis?.content_simplification ||
                              report.audio_analysis?.interaction_summary ||
                              report.timeline_narrative,
                            "No summary stored for this report."
                          )}
                        </p>

                        {report.metrics?.["Way to improve"] ? (
                          <div className="mt-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              <BookOpen className="h-3.5 w-3.5" /> Coaching tip
                            </p>
                            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                              {report.metrics["Way to improve"]}
                            </p>
                          </div>
                        ) : null}

                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/reports/${selectedTeacher.id}/${report.id}`)
                          }
                          className="btn btn-secondary mt-3 w-full py-2.5"
                        >
                          <FileText className="h-4 w-4" /> View full report
                        </button>
                      </article>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      <AppFooter />
    </div>
  );
};

export default Insights;
