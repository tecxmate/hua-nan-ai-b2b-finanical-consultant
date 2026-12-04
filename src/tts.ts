// Server text-to-speech helpers for POST /api/tts (Workers AI). Pure: no Cloudflare imports, so
// test/worker.test.mjs loads it directly.
//
// Model choice (checked 2026-12-04): @cf/myshell-ai/melotts, the only multilingual TTS on Workers AI, was
// DEPRECATED on 2026-11-20 and now fails with error 5028. Workers AI has no Chinese TTS model left, so:
//   en → @cf/deepgram/aura-2-en (TTS_MODEL_EN)            zh → TTS_MODEL_ZH, unset by default → 503 tts_unavailable
// Both are vars, so a future model can be switched in without a code change (melotts-style {prompt, lang} and
// aura-style {text, speaker, encoding} inputs are both supported).

/** Longest text sent to the model, after markdown is stripped. */
export const TTS_MAX = 600;
export const DEFAULT_TTS_MODEL_EN = "@cf/deepgram/aura-2-en";

/** "en" | "zh" as asked; otherwise guessed from the text (any CJK character → zh). */
export function ttsLang(asked: unknown, text: string): "en" | "zh" {
  if (asked === "en" || asked === "zh") return asked;
  return /[㐀-鿿豈-﫿]/.test(text) ? "zh" : "en";
}

/** The model's input: Deepgram Aura takes {text, speaker, encoding}; MeloTTS-style models take {prompt, lang}. */
export function ttsInput(model: string, text: string, lang: "en" | "zh"): Record<string, unknown> {
  return /deepgram\/aura/.test(model) ? { text, speaker: "luna", encoding: "mp3" } : { prompt: text, lang };
}

/**
 * Workers AI TTS output → MP3 bytes. Aura returns a ReadableStream; MeloTTS returned raw bytes or
 * `{ audio: "<base64>" }`. Anything else, or empty audio, is null and the caller answers 503.
 */
export async function decodeTtsAudio(out: unknown, maxBytes = 10_000_000): Promise<Uint8Array | null> {
  let bytes: Uint8Array | null = null;
  if (out instanceof Uint8Array) bytes = out;
  else if (out instanceof ArrayBuffer) bytes = new Uint8Array(out);
  else if (out instanceof ReadableStream) {
    const reader = out.getReader();
    const parts: Uint8Array[] = [];
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value instanceof Uint8Array ? value : new Uint8Array(value as ArrayBuffer);
      n += chunk.byteLength;
      if (n > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      parts.push(chunk);
    }
    bytes = new Uint8Array(n);
    let o = 0;
    for (const p of parts) {
      bytes.set(p, o);
      o += p.byteLength;
    }
  } else if (out && typeof out === "object" && typeof (out as { audio?: unknown }).audio === "string") {
    try {
      const bin = atob((out as { audio: string }).audio.replace(/\s+/g, ""));
      bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    } catch {
      return null;
    }
  }
  return bytes && bytes.byteLength > 0 ? bytes : null;
}
