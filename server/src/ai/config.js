export const GEMINI_API_KEY =
  (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();

export const CHAT_MODEL = (process.env.GEMINI_MODEL || "gemini-2.5-flash").trim();
export const EMBEDDING_MODEL = (
  process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001"
).trim();
export const EMBEDDING_DIM = 768;
export const llmEnabled = Boolean(GEMINI_API_KEY);

export const RUBRIC_VERSION = "parikshak-teaching-rubric-v1";

export const AI_MODE = llmEnabled ? "gemini" : "rule-based";
