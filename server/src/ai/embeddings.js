import crypto from "node:crypto";
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import {
  EMBEDDING_DIM,
  EMBEDDING_MODEL,
  GEMINI_API_KEY,
  llmEnabled,
} from "./config.js";

const STOPWORDS = new Set(
  "a an the and or but if then than that this these those is are was were be been being to of in on for with as at by from it its i you he she they we our your their not no do does did can could should would will just so very really about into over after before during while there here".split(
    " "
  )
);

let embedder = null;
let warned = false;
let activeMode = "local-hash";

if (GEMINI_API_KEY) {
  try {
    embedder = new GoogleGenerativeAIEmbeddings({
      apiKey: GEMINI_API_KEY,
      model: EMBEDDING_MODEL,
      outputDimensionality: EMBEDDING_DIM,
    });
    activeMode = "gemini";
  } catch (error) {
    console.warn("Gemini embeddings unavailable, using local hashed embeddings:", error.message);
  }
}

export const embeddingMode = activeMode;

const hashIndex = (value) => {
  const digest = crypto.createHash("sha256").update(value).digest();
  return digest.readUInt32BE(0) % EMBEDDING_DIM;
};

const tokenize = (text) =>
  String(text || "")
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu)
    ?.filter((token) => token.length > 1 && !STOPWORDS.has(token)) || [];

const normalize = (vector) => {
  const out = new Array(EMBEDDING_DIM).fill(0);
  for (let index = 0; index < Math.min(vector.length, EMBEDDING_DIM); index += 1) {
    out[index] = Number(vector[index]) || 0;
  }
  let magnitude = 0;
  for (const value of out) magnitude += value * value;
  magnitude = Math.sqrt(magnitude);
  if (!magnitude) return out;
  return out.map((value) => value / magnitude);
};

export const localEmbedding = (text) => {
  const tokens = tokenize(text);
  const vector = new Array(EMBEDDING_DIM).fill(0);

  tokens.forEach((token, index) => {
    vector[hashIndex(token)] += 1;
    if (tokens[index + 1]) {
      vector[hashIndex(`${token}_${tokens[index + 1]}`)] += 0.6;
    }
  });

  return normalize(vector);
};

export const embedDocuments = async (texts) => {
  if (embedder && texts.length) {
    try {
      const vectors = await embedder.embedDocuments(texts);
      activeMode = "gemini";
      return vectors.map(normalize);
    } catch (error) {
      activeMode = "local-hash";
      if (!warned) {
        warned = true;
        console.warn(
          "Gemini embedding request failed; falling back to local hashed embeddings:",
          error.message
        );
      }
    }
  }
  return texts.map(localEmbedding);
};

export const embedQuery = async (text) => {
  if (embedder) {
    try {
      const vector = normalize(await embedder.embedQuery(text));
      activeMode = "gemini";
      return vector;
    } catch (error) {
      activeMode = "local-hash";
      if (!warned) {
        warned = true;
        console.warn("Gemini query embedding failed; using local hashed embedding:", error.message);
      }
    }
  }
  return localEmbedding(text);
};

export const embeddingInfo = () => ({
  mode: activeMode,
  model: activeMode === "gemini" ? EMBEDDING_MODEL : "local-hash-768",
  dimensions: EMBEDDING_DIM,
  llmEnabled,
});
