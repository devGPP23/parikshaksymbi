import { pool } from "../db.js";
import { embedDocuments, embedQuery } from "./embeddings.js";
import { buildEventChunks, splitTranscript } from "./chunking.js";

const RRF_K = 60;

const vectorLiteral = (vector) => `[${vector.map((value) => Number(value).toFixed(6)).join(",")}]`;

const parseVector = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return [];
  }
};

const cosine = (left, right) => {
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  const length = Math.min(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    dot += left[index] * right[index];
    leftNorm += left[index] * left[index];
    rightNorm += right[index] * right[index];
  }
  if (!leftNorm || !rightNorm) return 0;
  return dot / Math.sqrt(leftNorm * rightNorm);
};

const insertChunksBatch = async (records, vectors) => {
  if (!records.length) return 0;
  const values = [];
  const placeholders = [];
  const BATCH_SIZE = 50;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (let start = 0; start < records.length; start += BATCH_SIZE) {
      values.length = 0;
      placeholders.length = 0;
      const slice = records.slice(start, start + BATCH_SIZE);
      slice.forEach((entry, offset) => {
        const base = offset * 11;
        placeholders.push(
          `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9},$${base + 10},$${base + 11}::vector)`
        );
        const { chunk, sourceType, teacherId, reportId, sourceId, index } = entry;
        values.push(
          sourceType,
          sourceId || chunk.sourceId || null,
          teacherId || null,
          reportId || null,
          chunk.chunkIndex ?? index,
          chunk.content,
          chunk.startSec ?? null,
          chunk.endSec ?? null,
          chunk.speaker ?? null,
          JSON.stringify(chunk.metadata || {}),
          vectorLiteral(vectors[start + offset])
        );
      });
      await client.query(
        `INSERT INTO ai_chunks (
           source_type, source_id, teacher_id, report_id, chunk_index, content,
           start_sec, end_sec, speaker, metadata, embedding
         ) VALUES ${placeholders.join(",")}`,
        values
      );
    }
    await client.query("COMMIT");
    return records.length;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const indexReportChunks = async ({
  reportId,
  teacherId,
  transcript,
  duration,
  events,
  audioTimeline,
}) => {
  await pool.query(
    "DELETE FROM ai_chunks WHERE report_id = $1 AND source_type IN ('transcript', 'event')",
    [reportId]
  );

  const transcriptChunks = splitTranscript({ text: transcript, duration });
  const eventChunks = buildEventChunks({ events, audioTimeline });

  const combined = [
    ...transcriptChunks.map((chunk, index) => ({
      chunk,
      index,
      sourceType: "transcript",
      teacherId,
      reportId,
    })),
    ...eventChunks.map((chunk, index) => ({
      chunk,
      index,
      sourceType: "event",
      teacherId,
      reportId,
    })),
  ];

  if (combined.length) {
    const vectors = await embedDocuments(combined.map((entry) => entry.chunk.content));
    await insertChunksBatch(combined, vectors);
  }

  return {
    transcript: transcriptChunks.length,
    events: eventChunks.length,
    total: combined.length,
  };
};

const candidateFilter = `(source_type IN ('transcript', 'event') AND report_id = $2)`;

export const hybridSearch = async ({ query, reportId, limit = 8, queryVector: precomputed }) => {
  const queryVector = precomputed || (await embedQuery(query));
  const vector = vectorLiteral(queryVector);
  const ftsQuery =
    (String(query).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
      .filter((token) => token.length > 2)
      .slice(0, 18)
      .join(" | ") || "classroom";

  const [vectorResult, textResult] = await Promise.all([
    pool.query(
      `SELECT id, content, start_sec, end_sec, speaker, source_type, metadata,
              1 - (embedding <=> $1::vector) AS vector_score,
              embedding::text AS embedding_text
       FROM ai_chunks
       WHERE ${candidateFilter}
       ORDER BY embedding <=> $1::vector
       LIMIT 24`,
      [vector, reportId]
    ),
    pool.query(
      `SELECT id, content, start_sec, end_sec, speaker, source_type, metadata,
              ts_rank_cd(content_tsv, to_tsquery('simple', $1)) AS text_score
       FROM ai_chunks
       WHERE content_tsv @@ to_tsquery('simple', $1)
         AND ${candidateFilter}
       ORDER BY text_score DESC
       LIMIT 24`,
      [ftsQuery, reportId]
    ),
  ]);

  const merged = new Map();

  vectorResult.rows.forEach((row, rank) => {
    merged.set(row.id, {
      ...row,
      vectorScore: Number(row.vector_score) || 0,
      textScore: 0,
      rrf: 1 / (RRF_K + rank + 1),
      embedding: parseVector(row.embedding_text),
    });
  });

  textResult.rows.forEach((row, rank) => {
    const existing = merged.get(row.id);
    if (existing) {
      existing.textScore = Number(row.text_score) || 0;
      existing.rrf += 1 / (RRF_K + rank + 1);
    } else {
      merged.set(row.id, {
        ...row,
        vectorScore: 0,
        textScore: Number(row.text_score) || 0,
        rrf: 1 / (RRF_K + rank + 1),
        embedding: null,
      });
    }
  });

  const candidates = Array.from(merged.values());
  if (!candidates.length) return [];

  const missingEmbeddings = candidates.filter((candidate) => !candidate.embedding);
  if (missingEmbeddings.length) {
    const embeddings = await pool.query(
      "SELECT id, embedding::text AS embedding_text FROM ai_chunks WHERE id = ANY($1::uuid[])",
      [missingEmbeddings.map((candidate) => candidate.id)]
    );
    const map = new Map(embeddings.rows.map((row) => [row.id, parseVector(row.embedding_text)]));
    missingEmbeddings.forEach((candidate) => {
      candidate.embedding = map.get(candidate.id) || [];
    });
  }

  const maxRrf = Math.max(...candidates.map((candidate) => candidate.rrf), 0.0001);
  const scored = candidates.map((candidate) => {
    const semantic = candidate.embedding?.length
      ? cosine(queryVector, candidate.embedding)
      : candidate.vectorScore;
    const lexical = candidate.textScore || 0;
    return {
      ...candidate,
      relevance: 0.72 * semantic + 0.18 * lexical + 0.1 * (candidate.rrf / maxRrf),
    };
  });

  // Diversity-aware rerank (MMR-lite). This prevents eight near-duplicate
  // transcript chunks from crowding out the rubric and event context.
  const selected = [];
  const poolCandidates = [...scored];
  while (poolCandidates.length && selected.length < limit) {
    poolCandidates.sort((left, right) => {
      const leftDiversity = selected.length
        ? Math.max(...selected.map((item) => cosine(left.embedding, item.embedding)))
        : 0;
      const rightDiversity = selected.length
        ? Math.max(...selected.map((item) => cosine(right.embedding, item.embedding)))
        : 0;
      return (
        right.relevance - 0.25 * rightDiversity - (left.relevance - 0.25 * leftDiversity)
      );
    });
    selected.push(poolCandidates.shift());
  }

  return selected.map((row) => ({
    id: row.id,
    content: row.content,
    startSec: row.start_sec === null ? null : Number(row.start_sec),
    endSec: row.end_sec === null ? null : Number(row.end_sec),
    speaker: row.speaker,
    sourceType: row.source_type,
    metadata: row.metadata || {},
    relevance: Number(row.relevance.toFixed(4)),
    semanticScore: Number((row.embedding?.length ? cosine(queryVector, row.embedding) : row.vectorScore).toFixed(4)),
    lexicalScore: Number(row.textScore.toFixed(4)),
  }));
};

export const retrievalStats = (query, evidence) => ({
  query,
  retrieved: evidence.length,
  topScore: evidence[0]?.relevance ?? 0,
  sourceTypes: evidence.reduce((accumulator, item) => {
    accumulator[item.sourceType] = (accumulator[item.sourceType] || 0) + 1;
    return accumulator;
  }, {}),
});

