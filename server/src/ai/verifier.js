import { RUBRIC_DIMENSIONS } from "./rubric.js";

const normalize = (text) =>
  String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

const tokens = (text) =>
  new Set(
    normalize(text)
      .split(" ")
      .filter((token) => token.length > 2)
  );

const overlap = (left, right) => {
  const leftTokens = tokens(left);
  const rightTokens = tokens(right);
  if (!leftTokens.size || !rightTokens.size) return 0;
  let hits = 0;
  leftTokens.forEach((token) => {
    if (rightTokens.has(token)) hits += 1;
  });
  return hits / leftTokens.size;
};

const supportCheck = (explanation, quote, content, dimensionId) => {
  const dimension = RUBRIC_DIMENSIONS.find((item) => item.id === dimensionId);
  const normalizedQuote = normalize(quote);
  const normalizedContent = normalize(content);
  if (normalizedQuote && normalizedContent.includes(normalizedQuote)) return true;

  const semanticOverlap = overlap(explanation, content);
  if (semanticOverlap >= 0.42) return true;

  const keywordHits = (dimension?.keywords || []).filter((keyword) =>
    normalizedContent.includes(normalize(keyword))
  ).length;

  if (keywordHits >= 2 && semanticOverlap >= 0.1) return true;
  if (keywordHits >= 1 && semanticOverlap >= 0.28) return true;
  return false;
};

export const verifyAssessment = ({ assessment, evidence, retryCount = 0 }) => {
  const evidenceById = new Map(evidence.map((item) => [item.id, item]));
  const usedEvidenceIds = new Set();

  const dimensions = (assessment.dimensions || []).map((dimension) => {
    const citations = (dimension.evidence_ids || [])
      .map((id) => evidenceById.get(id))
      .filter(Boolean)
      .slice(0, 3)
      .map((item) => {
        usedEvidenceIds.add(item.id);
        const quote = String(item.content || "").slice(0, 260);
        const supported = supportCheck(
          dimension.explanation || "",
          quote,
          item.content || "",
          dimension.id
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
    const numericScore =
      dimension.insufficient || dimension.score === null || dimension.score === undefined
        ? null
        : Math.min(5, Math.max(1, Number(dimension.score) || 1));
    return {
      ...dimension,
      score: numericScore,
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
