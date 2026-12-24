const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || 0));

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

const computeSignalMetrics = (channelData, sampleRate, duration) => {
  const frameSize = Math.max(1, Math.floor(sampleRate * 0.1));
  const frameRms = [];
  let totalSquares = 0;
  let pitchSum = 0;
  let pitchCount = 0;

  for (let start = 0; start < channelData.length; start += frameSize) {
    const end = Math.min(start + frameSize, channelData.length);
    let sum = 0;
    for (let index = start; index < end; index += 1) {
      sum += channelData[index] * channelData[index];
    }
    const rms = Math.sqrt(sum / Math.max(1, end - start));
    totalSquares += sum;
    frameRms.push(rms);

    if (frameRms.length % 8 === 0 && end - start >= 512) {
      const pitch = estimatePitch(channelData.subarray(start, Math.min(start + 2048, end)), sampleRate);
      if (pitch) {
        pitchSum += pitch;
        pitchCount += 1;
      }
    }
  }

  const avgRms = Math.sqrt(totalSquares / Math.max(1, channelData.length));
  const threshold = Math.max(0.008, avgRms * 0.38);
  let speechFrames = 0;
  let pauses = 0;
  let silenceRun = 0;

  for (const rms of frameRms) {
    if (rms < threshold) {
      silenceRun += 1;
    } else {
      if (silenceRun >= 5) pauses += 1; // >= 0.5s
      silenceRun = 0;
      speechFrames += 1;
    }
  }
  if (silenceRun >= 5) pauses += 1;

  const avgPitch = pitchCount ? Math.round(pitchSum / pitchCount) : 165;
  const estimatedPace = Math.round(clamp(104 + (avgPitch - 150) * 0.22, 85, 172));
  const speechRatio = frameRms.length ? Number((speechFrames / frameRms.length).toFixed(2)) : 0;

  return {
    duration: Number(duration.toFixed(2)),
    avgPitch,
    estimatedPace,
    speechRatio,
    pauses,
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
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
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
 * Decodes audio from an audio or video file in the browser, computes local acoustic
 * metrics, and (when large or video) downsamples to compact mono PCM WAV so large
 * classroom MP4 videos can be transcribed accurately by the server.
 */
export const prepareAudioForUpload = async (file, { maxUploadBytes = 40 * 1024 * 1024 } = {}) => {
  if (!file) return { audioFile: null, metrics: {} };

  const AudioContextClass =
    typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
  const OfflineContextClass =
    typeof window !== "undefined" &&
    (window.OfflineAudioContext || window.webkitOfflineAudioContext);

  if (!AudioContextClass) {
    return { audioFile: file, metrics: {} };
  }

  const audioContext = new AudioContextClass();
  try {
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await audioContext.decodeAudioData(arrayBuffer.slice(0));
    const channelData = decoded.getChannelData(0);
    const metrics = computeSignalMetrics(channelData, decoded.sampleRate, decoded.duration);

    const needsCompression =
      file.type.startsWith("video/") || file.size > 12 * 1024 * 1024;

    if (!needsCompression || !OfflineContextClass) {
      return { audioFile: file, metrics };
    }

    // Choose sample rate so resulting mono 16-bit WAV stays cleanly under the upload cap.
    const maxSeconds = Math.min(decoded.duration, 1800); // up to 30 min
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
      return { audioFile, metrics };
    }

    return { audioFile: file, metrics };
  } catch {
    return { audioFile: file, metrics: {} };
  } finally {
    audioContext.close().catch(() => {});
  }
};
