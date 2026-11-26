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
      "Cannot reach the API. Start it with: docker compose up -d --build",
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
    throw new ApiError(data?.error || `Request failed with status ${response.status}.`, response.status);
  }

  return data;
};

export const backendApi = {
  me: () => apiFetch("/auth/me"),
  login: (email, password) => apiFetch("/auth/login", { method: "POST", body: { email, password } }),
  register: (payload) => apiFetch("/auth/register", { method: "POST", body: payload }),
  logout: () => apiFetch("/auth/logout", { method: "POST" }),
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
  voiceFeedback: (payload) => apiFetch("/ai/voice-feedback", { method: "POST", body: payload }),
  speak: (payload) => apiFetch("/ai/voice/speak", { method: "POST", body: payload }),
  transcribe: (payload) => apiFetch("/ai/voice/transcribe", { method: "POST", body: payload }),
};

export const goalApi = {
  list: (teacherId) => apiFetch(`/goals?teacherId=${encodeURIComponent(teacherId)}`),
  create: (payload) => apiFetch("/goals", { method: "POST", body: payload }),
  update: (goalId, status) => apiFetch(`/goals/${goalId}`, { method: "PATCH", body: { status } }),
};
