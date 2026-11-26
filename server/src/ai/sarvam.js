export const SARVAM_API_KEY = (process.env.SARVAM_API_KEY || "").trim();
export const SARVAM_TTS_MODEL = (process.env.SARVAM_TTS_MODEL || "bulbul:v3").trim();
export const SARVAM_TTS_SPEAKER = (process.env.SARVAM_TTS_SPEAKER || "priya").trim();
export const SARVAM_STT_MODEL = (process.env.SARVAM_STT_MODEL || "saaras:v4").trim();
export const SARVAM_STT_MODE = (process.env.SARVAM_STT_MODE || "transcribe").trim();

export const sarvamEnabled = Boolean(SARVAM_API_KEY);

export const transcribeSpeech = async ({ audio, mimeType = "audio/wav" }) => {
  if (!sarvamEnabled) throw new Error("Sarvam is not configured.");
  const buffer = Buffer.from(String(audio), "base64");
  if (!buffer.length) throw new Error("Empty audio payload.");
  const normalizedType = String(mimeType).split(";")[0].trim() || "audio/webm";
  const extension = normalizedType.includes("webm")
    ? "webm"
    : normalizedType.includes("ogg")
      ? "ogg"
      : normalizedType.includes("mp4")
        ? "mp4"
        : "wav";
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: normalizedType }), `voice.${extension}`);
  form.append("model", SARVAM_STT_MODEL);
  form.append("mode", SARVAM_STT_MODE);

  const response = await fetch("https://api.sarvam.ai/speech-to-text", {
    method: "POST",
    headers: { "api-subscription-key": SARVAM_API_KEY },
    body: form,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      data?.error?.message || data?.detail || `Sarvam STT failed with ${response.status}.`
    );
  }
  return {
    transcript: String(data?.transcript || "").trim(),
    languageCode: data?.language_code || null,
    model: SARVAM_STT_MODEL,
    mode: SARVAM_STT_MODE,
  };
};

export const synthesizeSpeech = async ({ text, languageCode = "en-IN" }) => {
  if (!sarvamEnabled) throw new Error("Sarvam is not configured.");
  const response = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: {
      "api-subscription-key": SARVAM_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text: String(text).slice(0, 2500),
      target_language_code: languageCode,
      model: SARVAM_TTS_MODEL,
      speaker: SARVAM_TTS_SPEAKER,
      speech_sample_rate: 22050,
    }),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error?.message || data?.detail || `Sarvam TTS failed with ${response.status}.`);
  }
  const audio = data?.audios?.[0];
  if (!audio) throw new Error("Sarvam returned no audio.");
  return {
    audio,
    mimeType: "audio/wav",
    model: SARVAM_TTS_MODEL,
    speaker: SARVAM_TTS_SPEAKER,
    languageCode,
  };
};
