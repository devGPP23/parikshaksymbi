const RAW_API_URL = (import.meta.env.VITE_API_URL || "").trim();
export const API_URL = RAW_API_URL.replace(/\/$/, "");
export const isBackendEnabled = Boolean(API_URL);

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export const apiFetch = async (path, { method = "GET", body, headers = {} } = {}) => {
  if (!isBackendEnabled) {
    throw new ApiError("The API is not configured.", 0);
  }

  const requestHeaders = { ...headers };
  let payload = body;
  if (body && !(body instanceof FormData)) {
    requestHeaders["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      credentials: "include",
      headers: requestHeaders,
      body: payload,
    });
  } catch {
    throw new ApiError(
      "Unable to reach the Parikshak server. Please check your connection and try again.",
      0
    );
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!response.ok) {
    throw new ApiError(
      data?.error || `Request failed with status ${response.status}.`,
      response.status
    );
  }

  return data;
};

export const backendApi = {
  me: () => apiFetch("/auth/me"),
  login: (email, password) => apiFetch("/auth/login", { method: "POST", body: { email, password } }),
  register: (payload) => apiFetch("/auth/register", { method: "POST", body: payload }),
  logout: () => apiFetch("/auth/logout", { method: "POST" }),
  updateProfile: (payload) => apiFetch("/auth/me", { method: "PATCH", body: payload }),
  changePassword: (currentPassword, newPassword) =>
    apiFetch("/auth/change-password", {
      method: "POST",
      body: { currentPassword, newPassword },
    }),
};

export const coachApi = {
  status: () => apiFetch("/ai/status"),
  run: (reportId) => apiFetch("/ai/coach", { method: "POST", body: { reportId } }),
  trace: (runId) => apiFetch(`/ai/runs/${runId}`),
  workspace: (reportId) => apiFetch(`/ai/workspace/${reportId}`),
  transcribeMedia: (file, subject = "") => {
    const formData = new FormData();
    formData.append("file", file);
    if (subject) formData.append("subject", subject);
    return apiFetch("/ai/transcribe", { method: "POST", body: formData });
  },
  evaluateLecture: ({ transcript, reference, pdfFile, videoMetrics, subject, teacherName }) => {
    const formData = new FormData();
    formData.append("transcript", transcript || "");
    if (reference) formData.append("reference", reference);
    if (subject) formData.append("subject", subject);
    if (teacherName) formData.append("teacherName", teacherName);
    if (videoMetrics) formData.append("videoMetrics", JSON.stringify(videoMetrics));
    if (pdfFile) formData.append("pdf", pdfFile);
    return apiFetch("/ai/evaluate", { method: "POST", body: formData });
  },
  audioReport: ({ file, duration, signalMetrics, transcript, timeline }) => {
    const formData = new FormData();
    if (file) formData.append("file", file);
    if (duration) formData.append("duration", String(duration));
    if (signalMetrics) formData.append("signalMetrics", JSON.stringify(signalMetrics));
    if (transcript) formData.append("transcript", transcript);
    if (timeline) formData.append("timeline", JSON.stringify(timeline));
    return apiFetch("/ai/audio-report", { method: "POST", body: formData });
  },
  quickTip: (payload) => apiFetch("/ai/quick-tip", { method: "POST", body: payload }),
  feynman: (payload) => apiFetch("/ai/feynman", { method: "POST", body: payload }),
  voiceFeedback: (payload) => apiFetch("/ai/voice-feedback", { method: "POST", body: payload }),
  speak: (payload) => apiFetch("/ai/voice/speak", { method: "POST", body: payload }),
  transcribe: (payload) => apiFetch("/ai/voice/transcribe", { method: "POST", body: payload }),
};

export const goalApi = {
  list: (teacherId) => apiFetch(`/goals?teacherId=${encodeURIComponent(teacherId)}`),
  create: (payload) => apiFetch("/goals", { method: "POST", body: payload }),
  update: (goalId, status) => apiFetch(`/goals/${goalId}`, { method: "PATCH", body: { status } }),
};
