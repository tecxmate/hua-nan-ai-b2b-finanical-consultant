// Server text-to-speech helpers for POST /api/tts (Workers AI @cf/myshell-ai/melotts). Pure: no Cloudflare
// imports, so test/worker.test.mjs loads it directly.

/** Longest text sent to the model, after markdown is stripped (≈ 1 minute of speech at most). */
export const TTS_MAX = 600;

/** "en" | "zh" as asked; otherwise guessed from the text (any CJK character → zh). */
export function ttsLang(asked: unknown, text: string): "en" | "zh" {
  if (asked === "en" || asked === "zh") return asked;
  return /[㐀-鿿豈-﫿]/.test(text) ? "zh" : "en";
}

/**
 * melotts returns either raw MP3 bytes or `{ audio: "<base64 mp3>" }` (workers-types AiTextToSpeechOutput).
 * Accept both, plus an ArrayBuffer; anything else (or empty audio) is null and the caller answers 503.
 */
export function decodeTtsAudio(out: unknown): Uint8Array | null {
  let bytes: Uint8Array | null = null;
  if (out instanceof Uint8Array) bytes = out;
  else if (out instanceof ArrayBuffer) bytes = new Uint8Array(out);
  else if (out && typeof out === "object" && typeof (out as { audio?: unknown }).audio === "string") {
    try {
      const bin = atob((out as { audio: string }).audio.replace(/\s+/g, ""));
      bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    } catch {
      return null;
    }
  }
  return bytes && bytes.byteLength > 0 ? bytes : null;
}
