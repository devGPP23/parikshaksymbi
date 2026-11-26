const SENTENCE_PATTERN = /[^.!?…।]+[.!?…।]+|[^.!?…।]+$/g;

const approxTokens = (text) => Math.max(1, Math.round(String(text).length / 4));

export const timeToSeconds = (value) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (!value) return null;
  const parts = String(value).split(":").map(Number);
  if (parts.some((part) => Number.isNaN(part))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
};

export const splitTranscript = ({ text, duration = 0 }) => {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];

  const rawSentences = clean.match(SENTENCE_PATTERN) || [clean];
  const sentences = [];
  let cursor = 0;
  rawSentences.forEach((sentence) => {
    const trimmed = sentence.trim();
    if (!trimmed) return;
    const start = clean.indexOf(trimmed, cursor);
    const end = start + trimmed.length;
    cursor = end;
    sentences.push({ text: trimmed, start, end });
  });

  const totalChars = Math.max(1, clean.length);
  const chunks = [];
  let index = 0;

  for (let startIndex = 0; startIndex < sentences.length; ) {
    let endIndex = startIndex;
    let words = 0;
    while (
      endIndex < sentences.length &&
      (endIndex === startIndex || words + approxTokens(sentences[endIndex].text) <= 90)
    ) {
      words += approxTokens(sentences[endIndex].text);
      endIndex += 1;
      if (words >= 45) break;
    }

    const selected = sentences.slice(startIndex, endIndex);
    if (!selected.length) break;
    const content = selected.map((sentence) => sentence.text).join(" ");
    const startChar = selected[0].start;
    const endChar = selected[selected.length - 1].end;

    chunks.push({
      content,
      chunkIndex: index,
      startSec:
        duration > 0 ? Number(((startChar / totalChars) * duration).toFixed(2)) : null,
      endSec: duration > 0 ? Number(((endChar / totalChars) * duration).toFixed(2)) : null,
      speaker: null,
      metadata: { kind: "transcript", sentenceCount: selected.length },
    });
    index += 1;

    // One-sentence overlap preserves context across evidence boundaries.
    startIndex = Math.max(startIndex + 1, endIndex - 1);
  }

  return chunks;
};

export const buildEventChunks = ({ events = [], audioTimeline = [] }) => {
  const chunks = [];
  let index = 0;

  (events || []).forEach((event) => {
    const start = timeToSeconds(event.time);
    if (!event.desc) return;
    chunks.push({
      content: `Classroom event at ${event.time || "unknown time"}: ${event.desc}`,
      chunkIndex: index,
      startSec: start,
      endSec: start !== null ? start : null,
      speaker: null,
      metadata: {
        kind: "video_event",
        type: event.type || "event",
        timeLabel: event.time || null,
      },
    });
    index += 1;
  });

  (audioTimeline || []).forEach((segment) => {
    if (segment.start === undefined) return;
    chunks.push({
      content: `Audio segment ${segment.start}s-${segment.end}s, speaker ${segment.speaker || "Teacher"}, tone ${segment.emotion || "neutral"}: ${segment.content || "classroom talk"}`,
      chunkIndex: index,
      startSec: Number(segment.start),
      endSec: Number(segment.end),
      speaker: segment.speaker || "Teacher",
      metadata: {
        kind: "audio_segment",
        emotion: segment.emotion || null,
        confidence: segment.confidence ?? null,
      },
    });
    index += 1;
  });

  return chunks;
};


