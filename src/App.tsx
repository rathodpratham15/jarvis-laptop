import { useEffect, useRef, useState } from "react";
import { FluidOrb, OrbState } from "./components/FluidOrb";
import { IS_NATIVE, ask, speechUrl, speakWithSystemVoice, transcribe, Turn } from "./lib/api";
import { runLocalTool } from "./lib/tools";
import { startRecording, Recording } from "./lib/recorder";

type Phase = "idle" | "listening" | "transcribing" | "thinking" | "speaking";

export default function App() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [text, setText] = useState("");
  const [heard, setHeard] = useState("");
  const [turn, setTurn] = useState<Turn | null>(null);
  const [error, setError] = useState("");
  const rec = useRef<Recording | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const history = useRef<unknown[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const stopSpeaking = () => { audio.current?.pause(); speechSynthesis.cancel(); };

  const say = async (line: string) => {
    setPhase("speaking");
    const done = () => setPhase("idle");
    try {
      const url = await speechUrl(line);
      if (url) { stopSpeaking(); const a = new Audio(url); audio.current = a; a.onended = done; a.onerror = done; await a.play(); return; }
    } catch { /* fall through to the system voice */ }
    speakWithSystemVoice(line, done);
  };

  const onTimerDone = (message: string) => {
    if (IS_NATIVE) import("@tauri-apps/api/core").then((m) => m.invoke("show_panel"));
    setHeard(""); setTurn({ type: "answer", say: message }); say(message);
  };

  const submit = async (utterance: string) => {
    const u = utterance.trim();
    if (!u) return;
    stopSpeaking(); setError(""); setTurn(null); setHeard(u); setText(""); setPhase("thinking");
    try {
      let t = (IS_NATIVE ? await runLocalTool(u, { onTimerDone }).catch(() => null) : null) ?? null;
      if (t?.type === "forward") t = await ask(String(t.args?.utterance || u), history.current.slice(-6));
      else if (!t) t = await ask(u, history.current.slice(-6));
      history.current.push({ role: "user", content: u }, { role: "assistant", content: t.say || "" });
      setTurn(t);
      if (t.say) await say(t.say); else setPhase("idle");
    } catch (e) {
      setError("Can't reach JARVIS. Check your connection and the backend address."); setPhase("idle");
    }
  };

  const toggleMic = async () => {
    if (phase === "listening" && rec.current) {
      setPhase("transcribing");
      try {
        const wav = await rec.current.stop(); rec.current = null;
        const said = await transcribe(wav);
        if (!said.trim()) { setError("Didn't catch that. Try again."); setPhase("idle"); return; }
        await submit(said);
      } catch { setError("Couldn't transcribe that."); setPhase("idle"); }
      return;
    }
    stopSpeaking(); setError(""); setTurn(null); setHeard("");
    try { rec.current = await startRecording(); setPhase("listening"); }
    catch { setError("Microphone access is blocked. Allow it in your system settings."); }
  };

  // Esc closes the panel in the desktop shell (handled by the native side); here it just stops audio.
  useEffect(() => {
    if (IS_NATIVE) document.documentElement.classList.add("native");
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      stopSpeaking();
      if (IS_NATIVE) import("@tauri-apps/api/core").then((m) => m.invoke("hide_panel"));
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);

  const orb: OrbState = phase === "listening" ? "listening" : phase === "speaking" ? "speaking" : phase === "idle" ? "idle" : "thinking";
  const status = { idle: "Ask anything", listening: "Listening…", transcribing: "Transcribing…", thinking: "Thinking…", speaking: "" }[phase];

  return (
    <div className="app-viewport panel">
      <div className="panel-drag" data-tauri-drag-region />
      <div className="panel-orb"><FluidOrb size={120} state={orb} onClick={toggleMic} label="Speak" /></div>
      {heard && <p className="panel-heard">“{heard}”</p>}
      {status && !turn && !error && <p className="panel-status">{status}</p>}
      {error && <p className="panel-error">{error}</p>}
      {turn && (
        <div className="glass result panel-result">
          {turn.say && <p className="panel-say">{turn.say}</p>}
          {turn.card && <CardView card={turn.card} />}
        </div>
      )}
      <form className="glass composer panel-composer" onSubmit={(e) => { e.preventDefault(); submit(text); }}>
        <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask JARVIS…" aria-label="Ask JARVIS" />
        <button type="button" className={`composer-btn mic ${phase === "listening" ? "listening" : ""}`} onClick={toggleMic} aria-label="Speak">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
        </button>
      </form>
    </div>
  );
}

function CardView({ card }: { card: NonNullable<Turn["card"]> }) {
  return (
    <div className="panel-card">
      {card.title && <div className="panel-card-title">{card.title}</div>}
      {(card.big || card.subtitle) && <div className="panel-card-big"><span>{card.big}</span><em>{card.subtitle}</em></div>}
      {card.text && <p className="panel-card-text">{card.text}</p>}
      {card.rows?.map(([k, v], i) => <div className="panel-card-row" key={i}><span>{k}</span><span>{v}</span></div>)}
    </div>
  );
}
