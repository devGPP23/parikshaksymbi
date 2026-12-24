import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  MessageSquarePlus,
  Pencil,
  Plus,
  Star,
  Trash2,
  Users,
  X,
} from "lucide-react";
import Navbar, { AppFooter } from "./layout/Navbar";
import { useFirebase } from "../context/Firebase";
import {
  addReview,
  deleteTeacher,
  subscribeTeachers,
  updateTeacher,
} from "../services/db";
import { initials } from "../lib/format";
import {
  EmptyState,
  PageHeader,
  Spinner,
  StatusPill,
  cn,
} from "./ui/Primitives";

const CATEGORIES = {
  doubt: "Doubt solving",
  example: "Example quality",
  topic: "Topic coverage",
  interaction: "Class interaction",
};

const initialRatings = { doubt: 0, example: 0, topic: 0, interaction: 0 };

const Feedback = ({ userRole }) => {
  const navigate = useNavigate();
  const { isUserLoggedIn, currentUser, addTeacher } = useFirebase();

  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [ratings, setRatings] = useState(initialRatings);
  const [feedbackText, setFeedbackText] = useState("");
  const [classGrade, setClassGrade] = useState("");
  const [section, setSection] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState("");

  const [showAddTeacher, setShowAddTeacher] = useState(false);
  const [newTeacherName, setNewTeacherName] = useState("");
  const [newTeacherSubject, setNewTeacherSubject] = useState("");
  const [adding, setAdding] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState(null);
  const [editName, setEditName] = useState("");
  const [editSubject, setEditSubject] = useState("");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeTeachers(
      (data) => {
        setTeachers(data);
        setLoading(false);
      },
      (err) => {
        console.error("Teacher subscription failed:", err);
        setError("Could not load instructors. Check the API/database connection.");
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const openFeedback = (teacher) => {
    setSelectedTeacher(teacher);
    setRatings(initialRatings);
    setFeedbackText("");
    setClassGrade("");
    setSection("");
    setFormError("");
    setSuccess("");
  };

  const closeFeedback = () => setSelectedTeacher(null);

  const openEditTeacher = (teacher) => {
    setEditingTeacher(teacher);
    setEditName(teacher.name || "");
    setEditSubject(teacher.subject || "");
  };

  const handleUpdateTeacher = async () => {
    if (!editName.trim()) return;
    setEditing(true);
    try {
      await updateTeacher(editingTeacher.id, {
        name: editName.trim(),
        subject: editSubject.trim() || "General",
      });
      setEditingTeacher(null);
    } catch (err) {
      setError(err.message || "Could not update the instructor.");
    } finally {
      setEditing(false);
    }
  };

  const handleDeleteTeacher = async (teacher) => {
    const confirmed = window.confirm(
      `Delete ${teacher.name}? All reviews and reports for this instructor will also be deleted.`
    );
    if (!confirmed) return;
    try {
      await deleteTeacher(teacher.id);
    } catch (err) {
      setError(err.message || "Could not delete the instructor.");
    }
  };

  const submitFeedback = async () => {
    setFormError("");
    if (!isUserLoggedIn) {
      setFormError("Please sign in before sharing feedback.");
      return;
    }
    if (feedbackText.trim().length < 5) {
      setFormError("Please write a short comment.");
      return;
    }
    if (Object.values(ratings).some((value) => value === 0)) {
      setFormError("Please rate every category.");
      return;
    }

    const average = Math.round(
      Object.values(ratings).reduce((sum, value) => sum + value, 0) / 4
    );
    setSubmitting(true);
    try {
      await addReview(selectedTeacher.id, {
        rating: Math.min(5, Math.max(1, average)),
        feedback: feedbackText.trim(),
        classGrade: classGrade || undefined,
        section: section || undefined,
        user: currentUser?.displayName || "Anonymous",
        userEmail: currentUser?.email || "No Email",
        userPhoto: currentUser?.photoURL || null,
      });
      setSuccess("Feedback submitted. Thank you!");
      setFeedbackText("");
      setRatings(initialRatings);
      setClassGrade("");
      setSection("");
    } catch (err) {
      console.error(err);
      setFormError(err?.message || "Could not submit feedback. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddTeacher = async () => {
    if (!newTeacherName.trim()) return;
    setAdding(true);
    try {
      await addTeacher({ name: newTeacherName, subject: newTeacherSubject || "General" });
      setNewTeacherName("");
      setNewTeacherSubject("");
      setShowAddTeacher(false);
    } catch (err) {
      console.error(err);
      setError("Could not add the instructor. Please try again.");
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="page page-glow">
      <Navbar userRole={userRole} />
      <main className="container-page pb-16">
        <PageHeader
          eyebrow="Feedback portal"
          title="Help instructors improve"
          description="Share specific, constructive feedback after class. Reviews feed directly into each instructor's insight dashboard."
          actions={
            userRole === "admin" ? (
              <button type="button" onClick={() => setShowAddTeacher(true)} className="btn btn-primary">
                <Plus className="h-4 w-4" /> Add instructor
              </button>
            ) : null
          }
        />

        {error ? (
          <p className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </p>
        ) : null}

        {loading ? (
          <div className="mt-16 flex items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
            <Spinner className="h-5 w-5" /> Loading instructors…
          </div>
        ) : teachers.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No instructors yet"
            description="An admin can add the first instructor profile from this page."
            action={
              userRole === "admin" ? (
                <button type="button" onClick={() => setShowAddTeacher(true)} className="btn btn-primary">
                  <Plus className="h-4 w-4" /> Add instructor
                </button>
              ) : null
            }
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {teachers.map((teacher) => {
              const topics = Array.isArray(teacher.topics) ? teacher.topics : [];
              return (
                <article
                  key={teacher.id}
                  className="card flex flex-col p-5 transition duration-300 hover:-translate-y-1 hover:border-teal-300 hover:shadow-md dark:hover:border-teal-500/40"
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
                        {teacher.subject || "General"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                      <Star className="h-3.5 w-3.5 fill-current" />
                      {Number(teacher.rating) ? Number(teacher.rating).toFixed(1) : "New"}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {topics.slice(0, 3).map((topic, index) => (
                      <span
                        key={`${teacher.id}-${topic}-${index}`}
                        className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>

                  <div className="mt-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>{Number(teacher.ratingCount) || 0} reviews</span>
                    <span className="flex items-center gap-1 text-teal-700 dark:text-teal-300">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Authenticity {teacher.authenticity || 90}%
                    </span>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/insights?teacher=${teacher.id}`)}
                      className="btn btn-secondary py-2.5"
                    >
                      View stats
                    </button>
                    <button
                      type="button"
                      onClick={() => openFeedback(teacher)}
                      className="btn btn-primary py-2.5"
                    >
                      <MessageSquarePlus className="h-4 w-4" /> Feedback
                    </button>
                  </div>

                  {userRole === "admin" ? (
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openEditTeacher(teacher)}
                        className="btn btn-ghost py-2 text-xs"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTeacher(teacher)}
                        className="btn btn-ghost py-2 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </main>

      {selectedTeacher ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="card max-h-[92vh] w-full max-w-xl overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Rate {selectedTeacher.name}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {selectedTeacher.subject || "General"}
                </p>
              </div>
              <button
                type="button"
                onClick={closeFeedback}
                aria-label="Close"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="class-grade" className="label">
                    Class
                  </label>
                  <input
                    id="class-grade"
                    value={classGrade}
                    onChange={(event) => setClassGrade(event.target.value)}
                    placeholder="e.g. 10"
                    className="input"
                  />
                </div>
                <div>
                  <label htmlFor="class-section" className="label">
                    Section
                  </label>
                  <input
                    id="class-section"
                    value={section}
                    onChange={(event) => setSection(event.target.value)}
                    placeholder="e.g. B"
                    className="input"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="feedback-text" className="label">
                  Your experience
                </label>
                <textarea
                  id="feedback-text"
                  value={feedbackText}
                  onChange={(event) => setFeedbackText(event.target.value)}
                  placeholder="How was the explanation, pace and interaction?"
                  className="textarea h-24"
                />
              </div>

              <div className="space-y-3">
                {Object.entries(CATEGORIES).map(([key, label]) => (
                  <div key={key} className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRatings((current) => ({ ...current, [key]: star }))}
                          className={cn(
                            "text-xl transition hover:scale-110",
                            ratings[key] >= star
                              ? "text-amber-500"
                              : "text-slate-300 dark:text-slate-700"
                          )}
                          aria-label={`${label}: ${star}`}
                        >
                          ★
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {formError ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                  {formError}
                </p>
              ) : null}
              {success ? (
                <p className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-300">
                  {success}
                </p>
              ) : null}

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button type="button" onClick={closeFeedback} className="btn btn-ghost">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={submitFeedback}
                  disabled={submitting}
                  className="btn btn-primary"
                >
                  {submitting ? <Spinner /> : <MessageSquarePlus className="h-4 w-4" />} Submit feedback
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {showAddTeacher ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="card w-full max-w-md">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Add instructor</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Create a profile for evaluation and feedback.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddTeacher(false)}
                aria-label="Close"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <div>
                <label htmlFor="teacher-name" className="label">
                  Instructor name
                </label>
                <input
                  id="teacher-name"
                  value={newTeacherName}
                  onChange={(event) => setNewTeacherName(event.target.value)}
                  placeholder="e.g. Dr. Meera Iyer"
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="teacher-subject" className="label">
                  Subject or specialisation
                </label>
                <input
                  id="teacher-subject"
                  value={newTeacherSubject}
                  onChange={(event) => setNewTeacherSubject(event.target.value)}
                  placeholder="e.g. Mathematics"
                  className="input"
                />
              </div>
              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button type="button" onClick={() => setShowAddTeacher(false)} className="btn btn-ghost">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddTeacher}
                  disabled={adding || !newTeacherName.trim()}
                  className="btn btn-primary"
                >
                  {adding ? <Spinner /> : <Plus className="h-4 w-4" />} Create profile
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {editingTeacher ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="card w-full max-w-md">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Edit instructor</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Update the instructor profile shown across the app.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTeacher(null)}
                aria-label="Close"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <div>
                <label htmlFor="edit-teacher-name" className="label">
                  Instructor name
                </label>
                <input
                  id="edit-teacher-name"
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="edit-teacher-subject" className="label">
                  Subject or specialisation
                </label>
                <input
                  id="edit-teacher-subject"
                  value={editSubject}
                  onChange={(event) => setEditSubject(event.target.value)}
                  className="input"
                />
              </div>
              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingTeacher(null)}
                  className="btn btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleUpdateTeacher}
                  disabled={editing || !editName.trim()}
                  className="btn btn-primary"
                >
                  {editing ? <Spinner /> : <Pencil className="h-4 w-4" />} Save changes
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <AppFooter />
    </div>
  );
};

export default Feedback;
