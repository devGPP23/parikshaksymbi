import { RUBRIC_DIMENSIONS } from "./rubric.js";

const STOPWORDS = new Set(
  "a an the and or but if then than that this these those is are was were be been being to of in on for with as at by from it its i you he she they we our your their not no do does did can could should would will just so very really about into over after before during while there here teacher student class lesson evidence".split(
    " "
  )
);

const normalize = (text) =>
  String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

const contentTokens = (text) =>
  new Set(
    normalize(text)
      .split(" ")
      .filter((token) => token.length > 2 && !STOPWORDS.has(token))
  );

const overlap = (left, right) => {
  const leftTokens = contentTokens(left);
  const rightTokens = contentTokens(right);
  if (!leftTokens.size || !rightTokens.size) return 0;
  let hits = 0;
  leftTokens.forEach((token) => {
    if (rightTokens.has(token)) hits += 1;
  });
  return hits / leftTokens.size;
};

export const supportCheck = (explanation, content, dimensionId, relevance = 0) => {
  const dimension = RUBRIC_DIMENSIONS.find((item) => item.id === dimensionId);
  const normalizedContent = normalize(content);
  if (!normalizedContent) return false;

  const semanticOverlap = overlap(explanation, content);
  const keywordHits = (dimension?.keywords || []).filter((keyword) =>
    normalizedContent.includes(normalize(keyword))
  ).length;

  // Strong textual grounding between the claim's explanation and the cited chunk.
  if (semanticOverlap >= 0.25) return true;
  // Explicit rubric evidence signals present in the cited chunk.
  if (keywordHits >= 2) return true;
  // Combined rubric keyword + semantic or retrieval relevance.
  if (keywordHits >= 1 && (semanticOverlap >= 0.08 || Number(relevance) >= 0.32)) return true;
  return false;
};

export const verifyAssessment = ({ assessment, evidence, retryCount = 0 }) => {
  const evidenceById = new Map(evidence.map((item) => [item.id, item]));
  const usedEvidenceIds = new Set();

  const dimensions = (assessment.dimensions || []).map((dimension) => {
    const isInsufficient =
      Boolean(dimension.insufficient) ||
      dimension.score === null ||
      dimension.score === undefined;

    const citations = (dimension.evidence_ids || [])
      .map((id) => evidenceById.get(id))
      .filter(Boolean)
      .slice(0, 3)
      .map((item) => {
        usedEvidenceIds.add(item.id);
        const quote = String(item.content || "").slice(0, 260);
        const supported = supportCheck(
          dimension.explanation || "",
          item.content || "",
          dimension.id,
          item.relevance
        );
        return {
          chunkId: item.id,
          quote,
          startSec: item.startSec,
          endSec: item.endSec,
          sourceType: item.sourceType,
          speaker: item.speaker,
          relevance: item.relevance,
          supported,
        };
      });

    const supportedCitations = citations.filter((citation) => citation.supported);
    const numericScore = isInsufficient
      ? null
      : Math.min(5, Math.max(1, Number(dimension.score) || 1));

    return {
      ...dimension,
      score: numericScore,
      insufficient: isInsufficient,
      confidence: Math.min(1, Math.max(0, Number(dimension.confidence) || 0)),
      evidence: citations,
      supportedCitations: supportedCitations.length,
      citationCount: citations.length,
      evidenceCovered: supportedCitations.length > 0,
    };
  });

  const totalCitations = dimensions.reduce((sum, dimension) => sum + dimension.citationCount, 0);
  const supportedCitations = dimensions.reduce(
    (sum, dimension) => sum + dimension.supportedCitations,
    0
  );
  const dimensionsWithEvidence = dimensions.filter((dimension) => dimension.evidenceCovered);
  const coverage = dimensions.length ? dimensionsWithEvidence.length / dimensions.length : 0;
  const citationPrecision = totalCitations ? supportedCitations / totalCitations : 0;
  const missingDimensions = dimensions
    .filter((dimension) => !dimension.evidenceCovered)
    .map((dimension) => dimension.id);

  const needsRetry = coverage < 0.75 && retryCount < 1 && missingDimensions.length > 0;

  return {
    dimensions,
    coverage: Number(coverage.toFixed(2)),
    citationPrecision: Number(citationPrecision.toFixed(2)),
    missingDimensions,
    needsRetry,
    usedEvidenceIds: Array.from(usedEvidenceIds),
    totalCitations,
    supportedCitations,
  };
};

export const buildConfidence = ({ dimensions, coverage, citationPrecision, mode }) => {
  const scored = dimensions.filter((dimension) => dimension.score !== null);
  if (!scored.length) return 0;
  const averageSelfConfidence =
    scored.reduce((sum, dimension) => sum + (Number(dimension.confidence) || 0), 0) / scored.length;
  const modePenalty = mode === "gemini" ? 1 : 0.85;
  return Number(
    Math.min(
      0.98,
      Math.max(
        0.05,
        (averageSelfConfidence * 0.45 + coverage * 0.35 + citationPrecision * 0.2) * modePenalty
      )
    ).toFixed(3)
  );
};
