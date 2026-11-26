import { getStats } from "../services/db";

const richness = (report) =>
  (report.aiCoach?.dimensions?.length || 0) * 10 +
  (report.audio_analysis?.timeline?.length || 0) * 3 +
  (report.syllabus_coverage?.covered_topics?.length || 0) * 2 +
  (report.transcript_excerpt ? 4 : 0);

export const getSampleReportPath = async () => {
  try {
    const stats = await getStats();
    const reports = stats?.recentReports || [];
    const report = [...reports].sort((left, right) => richness(right) - richness(left))[0];
    if (!report?.teacherId || !report?.id) return null;
    return `/reports/${report.teacherId}/${report.id}`;
  } catch {
    return null;
  }
};
