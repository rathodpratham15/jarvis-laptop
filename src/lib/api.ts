// Same Flask backend as JARVIS Mobile. In the browser dev server /api is proxied; in the desktop app it is absolute.
const PROD = (typeof localStorage !== "undefined" && localStorage.getItem("jarvis.backend")) || "https://jarvis-mobile-backend.onrender.com";
const BASE = import.meta.env.DEV ? "" : PROD;

export interface Card { title?: string; big?: string; subtitle?: string; text?: string; rows?: string[][] }
export interface Turn { type: string; say?: string; card?: Card; error?: string; action?: string; args?: Record<string, unknown> }

export async function ask(utterance: string, history: unknown[] = []): Promise<Turn> {
  const r = await fetch(`${BASE}/api/assistant`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      utterance, history, units: "imperial",
      now: new Date().toString().slice(0, 40), tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  });
  if (!r.ok) throw new Error(`assistant ${r.status}`);
  return r.json();
}

export async function transcribe(wav: Blob): Promise<string> {
  const r = await fetch(`${BASE}/api/stt`, { method: "POST", body: wav });
  if (!r.ok) throw new Error(`stt ${r.status}`);
  return ((await r.json()).text as string) || "";
}

/** Returns an audio URL, or null when the backend says to use the system voice (503). */
export async function speechUrl(text: string): Promise<string | null> {
  const r = await fetch(`${BASE}/api/tts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
  if (!r.ok) return null;
  return URL.createObjectURL(await r.blob());
}

export function speakWithSystemVoice(text: string, onEnd: () => void) {
  const u = new SpeechSynthesisUtterance(text);
  u.onend = onEnd; u.onerror = onEnd;
  speechSynthesis.speak(u);
}
