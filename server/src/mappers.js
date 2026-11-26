export const toTeacher = (row) => ({
  id: row.id,
  name: row.name,
  subject: row.subject,
  topics: row.topics || [],
  rating: Number(row.rating) || 0,
  ratingCount: row.rating_count,
  authenticity: row.authenticity,
  bias: row.bias,
  createdAt: row.created_at,
});

export const toReview = (row) => ({
  id: row.id,
  teacherId: row.teacher_id,
  userId: row.user_id,
  rating: row.rating,
  feedback: row.feedback,
  user: row.user_name,
  userEmail: row.user_email,
  userPhoto: row.user_photo,
  classGrade: row.class_grade,
  section: row.section,
  timestamp: row.created_at,
});

export const toReport = (row) => ({
  id: row.id,
  teacherId: row.teacher_id,
  teacherName: row.teacher_name || null,
  createdBy: row.created_by,
  type: row.type,
  subject: row.subject,
  overall_rating: Number(row.overall_rating) || 0,
  improvement_percentage: row.improvement_percentage,
  metrics: row.metrics || {},
  text_analysis: row.text_analysis || {},
  video_analysis: row.video_analysis || {},
  syllabus_coverage: row.syllabus_coverage || {},
  timeline_narrative: row.timeline_narrative,
  audio_analysis: row.audio_analysis || {},
  transcript_excerpt: row.transcript_excerpt,
  videoMetrics: row.video_metrics || null,
  hasTranscript: Boolean(row.transcript),
  aiCoach: row.ai_coach || null,
  aiConfidence: row.ai_confidence === null || row.ai_confidence === undefined
    ? null
    : Number(row.ai_confidence),
  aiRunId: row.ai_run_id || null,
  analyzedBy: row.analyzed_by,
  userRole: row.user_role,
  demo: row.demo,
  timestamp: row.created_at,
});
