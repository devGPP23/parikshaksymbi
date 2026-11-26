import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { firestore as firestoreDb, isFirebaseEnabled } from "../lib/firebase";
import { apiFetch, isBackendEnabled } from "../lib/api";

const TEACHERS_KEY = "parikshak.teachers.v3";
const REVIEWS_KEY = (teacherId) => `parikshak.reviews.${teacherId}`;
const REPORTS_KEY = (teacherId) => `parikshak.reports.${teacherId}`;
const SEED_KEY = "parikshak.seeded.v3";
const TEACHERS_EVENT = "parikshak:teachers:changed";
const REVIEWS_EVENT = "parikshak:reviews:changed";

const nowIso = () => new Date().toISOString();
const uid = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const SEED_TEACHERS = [
  {
    id: "demo-1",
    name: "Dr. Ananya Sharma",
    subject: "Physics",
    topics: ["Mechanics", "Thermodynamics", "Waves"],
    rating: 4.7,
    ratingCount: 42,
    authenticity: 96,
    bias: 7,
    createdAt: "2025-11-02T09:00:00.000Z",
  },
  {
    id: "demo-2",
    name: "Rohit Verma",
    subject: "Computer Science",
    topics: ["Python", "Data Structures", "Algorithms"],
    rating: 4.4,
    ratingCount: 31,
    authenticity: 92,
    bias: 9,
    createdAt: "2025-10-18T09:00:00.000Z",
  },
  {
    id: "demo-3",
    name: "Meera Iyer",
    subject: "Mathematics",
    topics: ["Calculus", "Algebra", "Probability"],
    rating: 4.8,
    ratingCount: 56,
    authenticity: 98,
    bias: 5,
    createdAt: "2025-09-27T09:00:00.000Z",
  },
  {
    id: "demo-4",
    name: "Arjun Nair",
    subject: "Chemistry",
    topics: ["Organic Chemistry", "Periodic Table"],
    rating: 4.1,
    ratingCount: 24,
    authenticity: 89,
    bias: 12,
    createdAt: "2025-08-11T09:00:00.000Z",
  },
  {
    id: "demo-5",
    name: "Sara Khan",
    subject: "English",
    topics: ["Literature", "Grammar", "Creative Writing"],
    rating: 4.6,
    ratingCount: 37,
    authenticity: 94,
    bias: 8,
    createdAt: "2025-07-30T09:00:00.000Z",
  },
  {
    id: "demo-6",
    name: "Vikram Rao",
    subject: "Biology",
    topics: ["Genetics", "Human Anatomy", "Ecology"],
    rating: 4.3,
    ratingCount: 29,
    authenticity: 91,
    bias: 10,
    createdAt: "2025-07-04T09:00:00.000Z",
  },
];

const SEED_REVIEWS = {
  "demo-1": [
    {
      id: "review-1",
      rating: 5,
      feedback: "Explains difficult concepts with simple real-life examples. The class felt engaging throughout.",
      user: "Aarav Mehta",
      userEmail: "aarav@example.com",
      userPhoto: null,
      timestamp: "2026-01-13T10:10:00.000Z",
    },
    {
      id: "review-2",
      rating: 4,
      feedback: "Very clear board work. Would love a slightly slower pace during numerical problems.",
      user: "Isha Patel",
      userEmail: "isha@example.com",
      userPhoto: null,
      timestamp: "2026-01-08T07:30:00.000Z",
    },
  ],
  "demo-2": [
    {
      id: "review-3",
      rating: 5,
      feedback: "Live coding examples made data structures easy to visualise. Doubts were answered patiently.",
      user: "Kabir Singh",
      userEmail: "kabir@example.com",
      userPhoto: null,
      timestamp: "2026-01-05T12:00:00.000Z",
    },
  ],
  "demo-3": [
    {
      id: "review-4",
      rating: 5,
      feedback: "Step-by-step derivations and plenty of practice questions. Extremely helpful.",
      user: "Nisha Rao",
      userEmail: "nisha@example.com",
      userPhoto: null,
      timestamp: "2026-01-11T08:45:00.000Z",
    },
  ],
};

const SEED_REPORTS = {
  "demo-1": [
    {
      id: "report-1",
      type: "video",
      subject: "Rotational Motion",
      overall_rating: 4.5,
      improvement_percentage: 18,
      analyzedBy: "Demo Guest",
      userRole: "student",
      timestamp: "2026-01-14T11:20:00.000Z",
      metrics: {
        clarity_score: 91,
        example_quality: 88,
        doubt_resolution: 84,
        student_engagement: 89,
        content_simplification: 86,
        "Areas to Improve": "Reduce reading from notes while introducing new derivations.",
        "Way to improve": "Pause for two seconds after each key idea and ask a quick check-for-understanding question.",
      },
      text_analysis: {
        semantic_parsing: "Students asked two conceptual doubts about torque direction.",
        syllabus_coverage: "Moment of inertia, torque and angular momentum were covered.",
        suitable_examples: "Used a door hinge and a spinning top to explain torque.",
        content_simplification: "Strong simplification with visual analogies.",
        doubt_resolution_quality: "Doubts were answered clearly with worked examples.",
      },
      video_analysis: {
        body_language_score: 87,
        visual_summary:
          "Confident posture, consistent eye contact and purposeful hand gestures. A short stretch of note reading appeared near the middle of the lesson.",
        rubric_breakdown: "Engagement: 89/100, Delivery: 86/100, Professionalism: 90/100",
      },
      syllabus_coverage: {
        covered_topics: ["Torque", "Moment of inertia", "Angular momentum"],
        missing_topics: ["Conservation of angular momentum"],
        score: 80,
        summary: "Most of the planned sequence was covered. Conservation laws can be reinforced next class.",
      },
      timeline_narrative:
        "The lesson opened with a quick recap, moved into a demonstration of torque, and closed with guided numerical practice.",
      audio_analysis: {
        interaction_summary: "Teacher-led explanation with two short student question breaks.",
        feedback: "Good vocal energy. Add brief pauses after questions to invite more student responses.",
      },
    },
  ],
  "demo-2": [
    {
      id: "report-2",
      type: "audio",
      subject: "Recursion",
      overall_rating: 4.2,
      improvement_percentage: 22,
      analyzedBy: "Demo Guest",
      userRole: "student",
      timestamp: "2026-01-09T09:15:00.000Z",
      metrics: {
        clarity_score: 86,
        example_quality: 90,
        doubt_resolution: 80,
        student_engagement: 85,
        content_simplification: 88,
        "Areas to Improve": "Segment long explanations into smaller checkpoints.",
        "Way to improve": "Ask students to predict the next recursive call before revealing it.",
      },
      audio_analysis: {
        interaction_summary: "Clear explanation of base cases and recursive calls with live examples.",
        disturbance_conclusion: "Minimal background noise and no major interruptions.",
        feedback: "Strong energy and pacing. Add more student talk time during worked examples.",
      },
      timeline_narrative: "Recap of functions, recursion demo, then guided practice.",
    },
  ],
};

const readJson = (key, fallback) => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const writeJson = (key, value) => {
  window.localStorage.setItem(key, JSON.stringify(value));
};

const notify = (eventName, detail) => {
  window.dispatchEvent(new CustomEvent(eventName, { detail }));
};

const ensureSeed = () => {
  if (!window.localStorage.getItem(SEED_KEY)) {
    writeJson(TEACHERS_KEY, SEED_TEACHERS);
    Object.entries(SEED_REVIEWS).forEach(([id, reviews]) => writeJson(REVIEWS_KEY(id), reviews));
    Object.entries(SEED_REPORTS).forEach(([id, reports]) => writeJson(REPORTS_KEY(id), reports));
    window.localStorage.setItem(SEED_KEY, "true");
  } else if (!window.localStorage.getItem(TEACHERS_KEY)) {
    writeJson(TEACHERS_KEY, SEED_TEACHERS);
  }
};

const getDemoTeachers = () => readJson(TEACHERS_KEY, SEED_TEACHERS);
const saveDemoTeachers = (teachers) => writeJson(TEACHERS_KEY, teachers);
const getDemoReviews = (teacherId) => readJson(REVIEWS_KEY(teacherId), []);
const getDemoReports = (teacherId) => readJson(REPORTS_KEY(teacherId), []);

const sortByTimestamp = (items) =>
  [...items].sort((a, b) => {
    const left = new Date(a.timestamp || 0).getTime();
    const right = new Date(b.timestamp || 0).getTime();
    return right - left;
  });

const fetchBackendTeachers = async () => (await apiFetch("/teachers")).teachers || [];
const fetchBackendReviews = async (teacherId) =>
  (await apiFetch(`/teachers/${teacherId}/reviews`)).reviews || [];
const fetchBackendReports = async (teacherId) =>
  (await apiFetch(`/teachers/${teacherId}/reports`)).reports || [];

const startPolling = (callback, interval = 15000) => {
  const timer = setInterval(() => {
    callback().catch(() => {});
  }, interval);
  return () => clearInterval(timer);
};

export const subscribeTeachers = (callback, onError) => {
  if (isBackendEnabled) {
    let active = true;
    const emit = () =>
      fetchBackendTeachers()
        .then((teachers) => {
          if (active) callback(teachers);
        })
        .catch((error) => {
          if (active) onError?.(error);
        });

    emit();
    window.addEventListener(TEACHERS_EVENT, emit);
    const stopPolling = startPolling(emit);
    return () => {
      active = false;
      window.removeEventListener(TEACHERS_EVENT, emit);
      stopPolling();
    };
  }

  if (isFirebaseEnabled && firestoreDb) {
    return onSnapshot(
      collection(firestoreDb, "teachers"),
      (snapshot) => callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
      (error) => onError?.(error)
    );
  }

  ensureSeed();
  const emit = () => callback(getDemoTeachers());
  emit();
  window.addEventListener(TEACHERS_EVENT, emit);
  return () => window.removeEventListener(TEACHERS_EVENT, emit);
};

export const subscribeReviews = (teacherId, callback, onError) => {
  if (!teacherId) return () => {};

  if (isBackendEnabled) {
    let active = true;
    const emit = () =>
      fetchBackendReviews(teacherId)
        .then((reviews) => {
          if (active) callback(reviews);
        })
        .catch((error) => {
          if (active) onError?.(error);
        });

    emit();
    const handler = (event) => {
      if (!event.detail?.teacherId || event.detail.teacherId === teacherId) emit();
    };
    window.addEventListener(REVIEWS_EVENT, handler);
    const stopPolling = startPolling(emit);
    return () => {
      active = false;
      window.removeEventListener(REVIEWS_EVENT, handler);
      stopPolling();
    };
  }

  if (isFirebaseEnabled && firestoreDb) {
    const reviewsRef = collection(firestoreDb, "teachers", teacherId, "feedbacks");
    return onSnapshot(
      query(reviewsRef, orderBy("timestamp", "desc")),
      (snapshot) => callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
      (error) => onError?.(error)
    );
  }

  const emit = () => callback(sortByTimestamp(getDemoReviews(teacherId)));
  emit();
  const handler = (event) => {
    if (!event.detail?.teacherId || event.detail.teacherId === teacherId) emit();
  };
  window.addEventListener(REVIEWS_EVENT, handler);
  return () => window.removeEventListener(REVIEWS_EVENT, handler);
};

export const subscribeReports = (teacherId, callback, onError) => {
  if (!teacherId) return () => {};

  if (isBackendEnabled) {
    let active = true;
    const emit = () =>
      fetchBackendReports(teacherId)
        .then((reports) => {
          if (active) callback(reports);
        })
        .catch((error) => {
          if (active) onError?.(error);
        });

    emit();
    const handler = (event) => {
      if (!event.detail?.teacherId || event.detail.teacherId === teacherId) emit();
    };
    window.addEventListener(REVIEWS_EVENT, handler);
    const stopPolling = startPolling(emit);
    return () => {
      active = false;
      window.removeEventListener(REVIEWS_EVENT, handler);
      stopPolling();
    };
  }

  if (isFirebaseEnabled && firestoreDb) {
    const reportsRef = collection(firestoreDb, "teachers", teacherId, "analysis_reports");
    return onSnapshot(
      query(reportsRef, orderBy("timestamp", "desc")),
      (snapshot) => callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
      (error) => onError?.(error)
    );
  }

  const emit = () => callback(sortByTimestamp(getDemoReports(teacherId)));
  emit();
  const handler = (event) => {
    if (!event.detail?.teacherId || event.detail.teacherId === teacherId) emit();
  };
  window.addEventListener(REVIEWS_EVENT, handler);
  return () => window.removeEventListener(REVIEWS_EVENT, handler);
};

export const addTeacher = async (teacherData) => {
  const payload = {
    name: String(teacherData.name || "").trim(),
    subject: teacherData.subject || "General",
    topics: Array.isArray(teacherData.topics)
      ? teacherData.topics
      : teacherData.subject
        ? [teacherData.subject]
        : ["General"],
    rating: 0,
    ratingCount: 0,
    authenticity: 85 + Math.floor(Math.random() * 15),
    bias: 5 + Math.floor(Math.random() * 12),
  };

  if (!payload.name) throw new Error("Teacher name is required.");

  if (isBackendEnabled) {
    const data = await apiFetch("/teachers", {
      method: "POST",
      body: { name: payload.name, subject: payload.subject, topics: payload.topics },
    });
    notify(TEACHERS_EVENT);
    return data.teacher.id;
  }

  if (isFirebaseEnabled && firestoreDb) {
    const ref = await addDoc(collection(firestoreDb, "teachers"), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return ref.id;
  }

  ensureSeed();
  const teacher = { ...payload, id: uid("teacher"), createdAt: nowIso() };
  saveDemoTeachers([teacher, ...getDemoTeachers()]);
  notify(TEACHERS_EVENT);
  return teacher.id;
};

const recalcDemoRating = (teacherId) => {
  const reviews = getDemoReviews(teacherId);
  const teachers = getDemoTeachers();
  const index = teachers.findIndex((teacher) => teacher.id === teacherId);
  if (index === -1) return;
  const total = reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0);
  const average = reviews.length ? total / reviews.length : 0;
  teachers[index] = {
    ...teachers[index],
    rating: Number(average.toFixed(2)),
    ratingCount: reviews.length,
  };
  saveDemoTeachers(teachers);
  notify(TEACHERS_EVENT);
};

export const addReview = async (teacherId, review) => {
  const payload = {
    rating: Number(review.rating) || 0,
    feedback: String(review.feedback || "").trim(),
    user: review.user || "Anonymous",
    userEmail: review.userEmail || "No Email",
    userPhoto: review.userPhoto || null,
  };

  if (isBackendEnabled) {
    await apiFetch(`/teachers/${teacherId}/reviews`, {
      method: "POST",
      body: {
        rating: payload.rating,
        feedback: payload.feedback,
        classGrade: review.classGrade,
        section: review.section,
      },
    });
    notify(REVIEWS_EVENT, { teacherId });
    notify(TEACHERS_EVENT);
    return;
  }

  if (isFirebaseEnabled && firestoreDb) {
    const reviewsRef = collection(firestoreDb, "teachers", teacherId, "feedbacks");
    await addDoc(reviewsRef, { ...payload, timestamp: serverTimestamp() });
    const snapshot = await getDocs(reviewsRef);
    const ratings = snapshot.docs.map((item) => Number(item.data().rating || 0));
    const average = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;
    await updateDoc(doc(firestoreDb, "teachers", teacherId), {
      rating: Number(average.toFixed(2)),
      ratingCount: ratings.length,
    });
    return;
  }

  const reviews = getDemoReviews(teacherId);
  reviews.unshift({
    ...payload,
    id: uid("review"),
    timestamp: nowIso(),
  });
  writeJson(REVIEWS_KEY(teacherId), reviews);
  recalcDemoRating(teacherId);
  notify(REVIEWS_EVENT, { teacherId });
};

export const addReport = async (teacherId, report) => {
  if (!teacherId) return null;

  if (isBackendEnabled) {
    const data = await apiFetch(`/teachers/${teacherId}/reports`, {
      method: "POST",
      body: report,
    });
    notify(REVIEWS_EVENT, { teacherId });
    return data.report.id;
  }

  if (isFirebaseEnabled && firestoreDb) {
    const reportsRef = collection(firestoreDb, "teachers", teacherId, "analysis_reports");
    const ref = await addDoc(reportsRef, { ...report, timestamp: serverTimestamp() });
    return ref.id;
  }

  const reports = getDemoReports(teacherId);
  const record = { ...report, id: uid("report"), timestamp: nowIso() };
  writeJson(REPORTS_KEY(teacherId), [record, ...reports]);
  notify(REVIEWS_EVENT, { teacherId });
  return record.id;
};

export const findOrCreateTeacher = async (name, subject) => {
  const trimmed = String(name || "").trim();
  if (!trimmed) return null;

  if (isBackendEnabled) {
    const data = await apiFetch("/teachers/resolve", {
      method: "POST",
      body: { name: trimmed, subject: subject || "General" },
    });
    notify(TEACHERS_EVENT);
    return data.teacher;
  }

  if (isFirebaseEnabled && firestoreDb) {
    const snapshot = await getDocs(collection(firestoreDb, "teachers"));
    const match = snapshot.docs.find(
      (item) => String(item.data().name || "").toLowerCase() === trimmed.toLowerCase()
    );
    if (match) return { id: match.id, ...match.data() };
    const id = await addTeacher({ name: trimmed, subject });
    return { id, name: trimmed, subject, topics: subject ? [subject] : ["General"] };
  }

  ensureSeed();
  const teachers = getDemoTeachers();
  const match = teachers.find(
    (teacher) => String(teacher.name || "").toLowerCase() === trimmed.toLowerCase()
  );
  if (match) return match;
  const id = await addTeacher({ name: trimmed, subject });
  return { id, name: trimmed, subject, topics: subject ? [subject] : ["General"] };
};

export const getTeacherById = async (teacherId) => {
  if (isBackendEnabled) {
    const teachers = await fetchBackendTeachers();
    return teachers.find((teacher) => teacher.id === teacherId) || null;
  }

  if (isFirebaseEnabled && firestoreDb) {
    const snapshot = await getDocs(collection(firestoreDb, "teachers"));
    const match = snapshot.docs.find((item) => item.id === teacherId);
    return match ? { id: match.id, ...match.data() } : null;
  }
  ensureSeed();
  return getDemoTeachers().find((teacher) => teacher.id === teacherId) || null;
};

const getDemoAllReviews = () => {
  ensureSeed();
  return getDemoTeachers().flatMap((teacher) =>
    getDemoReviews(teacher.id).map((review) => ({ ...review, teacherId: teacher.id }))
  );
};

const getDemoAllReports = () => {
  ensureSeed();
  return getDemoTeachers().flatMap((teacher) =>
    getDemoReports(teacher.id).map((report) => ({
      ...report,
      teacherId: teacher.id,
      teacherName: teacher.name,
    }))
  );
};

export const getStats = async () => {
  if (isBackendEnabled) {
    return apiFetch("/stats");
  }

  const teachers = getDemoTeachers();
  const reviews = getDemoAllReviews();
  const reports = getDemoAllReports();
  const rated = teachers.filter((teacher) => Number(teacher.rating) > 0);
  const averageRating = rated.length
    ? rated.reduce((sum, teacher) => sum + Number(teacher.rating), 0) / rated.length
    : 0;

  const distribution = [5, 4, 3, 2, 1].map((rating) => ({
    rating,
    count: reviews.filter((review) => Number(review.rating) === rating).length,
  }));

  const trend = Array.from({ length: 7 }).map((_, index) => {
    const day = new Date();
    day.setDate(day.getDate() - (6 - index));
    const key = day.toISOString().slice(0, 10);
    const count = reports.filter((report) => String(report.timestamp || "").slice(0, 10) === key).length;
    return {
      label: day.toLocaleDateString(undefined, { weekday: "short" }),
      count,
    };
  });

  return {
    counts: {
      teachers: teachers.length,
      users: 0,
      reviews: reviews.length,
      reports: reports.length,
    },
    averageRating: Number(averageRating.toFixed(2)),
    ratingDistribution: distribution,
    topTeachers: [...teachers].sort((a, b) => Number(b.rating) - Number(a.rating)).slice(0, 5),
    recentReports: [...reports]
      .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))
      .slice(0, 8),
    trend,
    demo: true,
  };
};

export const getMyReports = async () => {
  if (isBackendEnabled) {
    return (await apiFetch("/me/reports")).reports || [];
  }
  return getDemoAllReports().sort(
    (a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0)
  );
};

export const getReport = async (teacherId, reportId) => {
  if (isBackendEnabled) {
    return (await apiFetch(`/teachers/${teacherId}/reports/${reportId}`)).report;
  }
  ensureSeed();
  const report = getDemoReports(teacherId).find((item) => item.id === reportId);
  if (!report) return null;
  const teacher = getDemoTeachers().find((item) => item.id === teacherId);
  return { ...report, teacherId, teacherName: teacher?.name || null };
};

export const deleteReview = async (teacherId, reviewId) => {
  if (isBackendEnabled) {
    await apiFetch(`/teachers/${teacherId}/reviews/${reviewId}`, { method: "DELETE" });
    notify(REVIEWS_EVENT, { teacherId });
    notify(TEACHERS_EVENT);
    return;
  }

  const reviews = getDemoReviews(teacherId).filter((review) => review.id !== reviewId);
  writeJson(REVIEWS_KEY(teacherId), reviews);
  recalcDemoRating(teacherId);
  notify(REVIEWS_EVENT, { teacherId });
};

export const deleteReport = async (teacherId, reportId) => {
  if (isBackendEnabled) {
    await apiFetch(`/teachers/${teacherId}/reports/${reportId}`, { method: "DELETE" });
    notify(REVIEWS_EVENT, { teacherId });
    return;
  }

  const reports = getDemoReports(teacherId).filter((report) => report.id !== reportId);
  writeJson(REPORTS_KEY(teacherId), reports);
  notify(REVIEWS_EVENT, { teacherId });
};

export const updateTeacher = async (teacherId, data) => {
  if (isBackendEnabled) {
    const result = await apiFetch(`/teachers/${teacherId}`, { method: "PATCH", body: data });
    notify(TEACHERS_EVENT);
    return result.teacher;
  }

  const teachers = getDemoTeachers();
  const index = teachers.findIndex((teacher) => teacher.id === teacherId);
  if (index === -1) throw new Error("Teacher not found.");
  teachers[index] = { ...teachers[index], ...data };
  saveDemoTeachers(teachers);
  notify(TEACHERS_EVENT);
  return teachers[index];
};

export const deleteTeacher = async (teacherId) => {
  if (isBackendEnabled) {
    await apiFetch(`/teachers/${teacherId}`, { method: "DELETE" });
    notify(TEACHERS_EVENT);
    return;
  }

  saveDemoTeachers(getDemoTeachers().filter((teacher) => teacher.id !== teacherId));
  window.localStorage.removeItem(REVIEWS_KEY(teacherId));
  window.localStorage.removeItem(REPORTS_KEY(teacherId));
  notify(TEACHERS_EVENT);
};
