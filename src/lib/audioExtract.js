const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || 0));
const SEGMENT_SECONDS = 30;

const estimatePitch = (chunk, sampleRate) => {
  let crossings = 0;
  for (let index = 1; index < chunk.length; index += 1) {
    if (
      (chunk[index - 1] < 0 && chunk[index] >= 0) ||
      (chunk[index - 1] >= 0 && chunk[index] < 0)
    ) {
      crossings += 1;
    }
  }
  const pitch = (crossings * sampleRate) / (2 * chunk.length);
  if (pitch < 60 || pitch > 500) return null;
  return pitch;
};

const classifySegment = (rms, avgRms, pitch, avgPitch) => {
  const energy = avgRms ? rms / avgRms : 1;
  const pitchRatio = avgPitch ? pitch / avgPitch : 1;
  if (energy > 1.55) return { emotion: "High energy", confidence: clamp(energy / 2, 0.35, 0.98) };
  if (energy < 0.55) return { emotion: "Quiet", confidence: clamp(1 - energy, 0.35, 0.95) };
  if (pitchRatio > 1.12) return { emotion: "Dynamic", confidence: clamp(pitchRatio / 1.5, 0.4, 0.95) };
  if (pitchRatio < 0.9) return { emotion: "Steady", confidence: clamp(1.4 - pitchRatio, 0.4, 0.9) };
  return { emotion: "Even", confidence: clamp(0.55 + Math.abs(1 - energy) * 0.2, 0.45, 0.9) };
};

const buildPauseInventory = (data, sampleRate) => {
  const frameSeconds = 0.1;
  const frameSize = Math.max(1, Math.floor(sampleRate * frameSeconds));
  const frames = [];
  let totalSquares = 0;
  let sampleCount = 0;

  for (let start = 0; start < data.length; start += frameSize) {
    const end = Math.min(start + frameSize, data.length);
    let sum = 0;
    for (let index = start; index < end; index += 1) {
      sum += data[index] * data[index];
    }
    const rms = Math.sqrt(sum / Math.max(1, end - start));
    totalSquares += sum;
    sampleCount += end - start;
    frames.push({ start: start / sampleRate, end: end / sampleRate, rms });
  }

  const avgRms = Math.sqrt(totalSquares / Math.max(1, sampleCount));
  const threshold = Math.max(0.008, avgRms * 0.38);
  const pauses = [];
  let silenceStart = null;
  let speechSeconds = 0;
  let silenceSeconds = 0;

  frames.forEach((frame) => {
    if (frame.rms < threshold) {
      silenceSeconds += frame.end - frame.start;
      if (silenceStart === null) silenceStart = frame.start;
    } else {
      speechSeconds += frame.end - frame.start;
      if (silenceStart !== null) {
        const duration = frame.start - silenceStart;
        if (duration >= 0.5) {
          pauses.push({
            start: Number(silenceStart.toFixed(2)),
            end: Number(frame.start.toFixed(2)),
            duration: Number(duration.toFixed(2)),
          });
        }
        silenceStart = null;
      }
    }
  });

  if (silenceStart !== null) {
    const end = frames.length ? frames[frames.length - 1].end : 0;
    const duration = end - silenceStart;
    if (duration >= 0.5) {
      pauses.push({
        start: Number(silenceStart.toFixed(2)),
        end: Number(end.toFixed(2)),
        duration: Number(duration.toFixed(2)),
      });
    }
  }

  const longestPause = pauses.reduce((max, pause) => Math.max(max, pause.duration), 0);
  const averagePause = pauses.length
    ? pauses.reduce((sum, pause) => sum + pause.duration, 0) / pauses.length
    : 0;

  return {
    speechSeconds: Number(speechSeconds.toFixed(1)),
    silenceSeconds: Number(silenceSeconds.toFixed(1)),
    speechRatio:
      speechSeconds + silenceSeconds > 0
        ? Number((speechSeconds / (speechSeconds + silenceSeconds)).toFixed(3))
        : 0,
    pauses: pauses.slice(0, 120),
    pauseCount: pauses.length,
    longestPause: Number(longestPause.toFixed(2)),
    averagePause: Number(averagePause.toFixed(2)),
    pausesOver1s: pauses.filter((pause) => pause.duration >= 1).length,
    pausesOver3s: pauses.filter((pause) => pause.duration >= 3).length,
  };
};

const buildWaveformPeaks = (data, bars = 240) => {
  const block = Math.max(1, Math.floor(data.length / bars));
  return Array.from({ length: bars }).map((_, barIndex) => {
    let peak = 0;
    const start = barIndex * block;
    const end = Math.min(start + block, data.length);
    for (let index = start; index < end; index += 1) {
      peak = Math.max(peak, Math.abs(data[index]));
    }
    return Number(peak.toFixed(3));
  });
};

const computeFullAcousticProfile = (data, sampleRate, duration) => {
  const pauseInventory = buildPauseInventory(data, sampleRate);
  const peaks = buildWaveformPeaks(data, 240);

  const segmentSamples = Math.floor(SEGMENT_SECONDS * sampleRate);
  const buckets = [];
  for (let startSample = 0; startSample < data.length; startSample += segmentSamples) {
    const endSample = Math.min(startSample + segmentSamples, data.length);
    let sumSquares = 0;
    let pitchSum = 0;
    let pitchCount = 0;
    let samples = 0;

    for (let pos = startSample; pos < endSample; pos += 8192) {
      const chunk = data.subarray(pos, Math.min(pos + 2048, endSample));
      if (chunk.length < 512) continue;
      for (let index = 0; index < chunk.length; index += 1) {
        sumSquares += chunk[index] * chunk[index];
      }
      samples += chunk.length;
      const pitch = estimatePitch(chunk, sampleRate);
      if (pitch) {
        pitchSum += pitch;
        pitchCount += 1;
      }
    }

    const rms = Math.sqrt(sumSquares / Math.max(1, samples));
    buckets.push({
      start: Number((startSample / sampleRate).toFixed(1)),
      end: Number((endSample / sampleRate).toFixed(1)),
      rms,
      pitch: pitchCount ? pitchSum / pitchCount : 0,
    });
  }

  const avgRms =
    buckets.reduce((sum, bucket) => sum + bucket.rms, 0) / Math.max(1, buckets.length);
  const pitched = buckets.filter((bucket) => bucket.pitch > 0);
  const avgPitch = pitched.length
    ? Math.round(pitched.reduce((sum, bucket) => sum + bucket.pitch, 0) / pitched.length)
    : 165;
  const estimatedPace = Math.round(clamp(104 + (avgPitch - 150) * 0.22, 85, 172));

  const localTimeline = buckets.map((bucket) => {
    const classification = classifySegment(bucket.rms, avgRms, bucket.pitch, avgPitch);
    return {
      start: bucket.start,
      end: bucket.end,
      emotion: classification.emotion,
      confidence: Number(classification.confidence.toFixed(2)),
      speaker: "Teacher",
      content: "Classroom explanation segment.",
    };
  });

  const disturbances = buckets
    .filter((bucket) => bucket.rms > avgRms * 1.8)
    .map((bucket, index) => ({
      start: Math.round(bucket.start),
      end: Math.round(bucket.end),
      type: index % 2 ? "Loud noise" : "Volume spike",
    }));

  const coachingCues = [];
  if (pauseInventory.speechRatio > 0.9) {
    coachingCues.push({
      title: "Speech fills most of the recording",
      detail: `${Math.round(pauseInventory.speechRatio * 100)}% of the audio contains speech. Add a think-pair-share so students get thinking time.`,
    });
  }
  if (pauseInventory.longestPause < 3) {
    coachingCues.push({
      title: "No long thinking pauses found",
      detail: `Longest pause was ${pauseInventory.longestPause.toFixed(1)}s. Aim for 3–5 seconds after key questions.`,
    });
  }
  if (pauseInventory.pausesOver3s < 2) {
    coachingCues.push({
      title: "Few 3-second wait-time pauses",
      detail: `${pauseInventory.pausesOver3s} pause(s) reached 3 seconds. Count silently to three after asking a question.`,
    });
  }
  if (estimatedPace > 160) {
    coachingCues.push({
      title: "Speaking pace may be fast",
      detail: `Estimated pace is ${estimatedPace} bpm. Slow down around new concepts and check understanding.`,
    });
  } else if (estimatedPace < 90) {
    coachingCues.push({
      title: "Speaking pace may be slow",
      detail: `Estimated pace is ${estimatedPace} bpm. Keep transitions brisk between explanation and practice.`,
    });
  }
  if (disturbances.length) {
    coachingCues.push({
      title: "Noise spikes detected",
      detail: `${disturbances.length} loud segment(s) detected. Move closer to the microphone or reduce background chatter.`,
    });
  }
  if (!coachingCues.length) {
    coachingCues.push({
      title: "Balanced vocal & pause profile",
      detail: "Speech and pauses look balanced. Keep checking for understanding after each key idea.",
    });
  }

  const paceScore = Number(clamp(10 - Math.abs(estimatedPace - 120) / 12, 1, 10).toFixed(1));
  const pauseScore = Number(
    clamp(4 + pauseInventory.pausesOver3s * 1.2 + Math.min(4, pauseInventory.longestPause) * 0.8, 1, 10).toFixed(1)
  );
  const noiseScore = Number(clamp(10 - disturbances.length * 1.5, 1, 10).toFixed(1));

  return {
    duration: Number(duration.toFixed(2)),
    avgPitch,
    estimatedPace,
    speechRatio: pauseInventory.speechRatio,
    pauses: pauseInventory.pauseCount,
    pauseInventory,
    waveform: {
      peaks,
      duration: Number(duration.toFixed(2)),
      pauses: pauseInventory.pauses,
    },
    disturbances,
    coachingCues,
    localTimeline,
    signalScores: {
      pace: paceScore,
      pause: pauseScore,
      noise: noiseScore,
    },
  };
};

const encodeMonoWav = (samples, sampleRate) => {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeString = (offset, value) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
};

/**
 * Decodes audio from any video/audio file in the browser, computes the full acoustic
 * profile (waveform, pause inventory, pitch, pace, disturbances, coaching cues), and
 * downsamples large files/videos to compact mono WAV for server-side Gemini transcription.
 */
export const prepareAudioForUpload = async (file, { maxUploadBytes = 40 * 1024 * 1024 } = {}) => {
  if (!file) return { audioFile: null, metrics: {}, acousticProfile: null };

  const AudioContextClass =
    typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
  const OfflineContextClass =
    typeof window !== "undefined" &&
    (window.OfflineAudioContext || window.webkitOfflineAudioContext);

  if (!AudioContextClass) {
    return { audioFile: file, metrics: {}, acousticProfile: null };
  }

  const audioContext = new AudioContextClass();
  try {
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await audioContext.decodeAudioData(arrayBuffer.slice(0));
    const channelData = decoded.getChannelData(0);
    const acousticProfile = computeFullAcousticProfile(
      channelData,
      decoded.sampleRate,
      decoded.duration
    );
    const metrics = {
      duration: acousticProfile.duration,
      avgPitch: acousticProfile.avgPitch,
      estimatedPace: acousticProfile.estimatedPace,
      speechRatio: acousticProfile.speechRatio,
      pauses: acousticProfile.pauses,
    };

    const needsCompression =
      file.type.startsWith("video/") || file.size > 12 * 1024 * 1024;

    if (!needsCompression || !OfflineContextClass) {
      return { audioFile: file, metrics, acousticProfile };
    }

    const maxSeconds = Math.min(decoded.duration, 1800);
    const targetRate = maxSeconds > 900 ? 8000 : maxSeconds > 480 ? 12000 : 16000;
    const frameCount = Math.max(1, Math.ceil(maxSeconds * targetRate));

    const offline = new OfflineContextClass(1, frameCount, targetRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0, 0, maxSeconds);

    const rendered = await offline.startRendering();
    const wavBlob = encodeMonoWav(rendered.getChannelData(0), targetRate);

    if (wavBlob.size <= maxUploadBytes) {
      const baseName = String(file.name || "recording").replace(/\.[^.]+$/, "");
      const audioFile = new File([wavBlob], `${baseName}.wav`, { type: "audio/wav" });
      return { audioFile, metrics, acousticProfile };
    }

    return { audioFile: file, metrics, acousticProfile };
  } catch {
    return { audioFile: file, metrics: {}, acousticProfile: null };
  } finally {
    audioContext.close().catch(() => {});
  }
};
