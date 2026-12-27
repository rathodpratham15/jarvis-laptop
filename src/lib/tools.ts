// Things the laptop can do itself, without asking the model: open apps and sites, timers, clipboard, folders.
// Anything not recognised here goes on to the assistant backend.
import { IS_NATIVE, Turn } from "./api";

type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
let invokeFn: Invoke | null = null;
async function invoke(cmd: string, args?: Record<string, unknown>) {
  if (!IS_NATIVE) throw new Error("desktop only");
  if (!invokeFn) invokeFn = (await import("@tauri-apps/api/core")).invoke as Invoke;
  return invokeFn(cmd, args);
}

const SITES: Record<string, string> = {
  youtube: "https://www.youtube.com", gmail: "https://mail.google.com", google: "https://www.google.com",
  github: "https://github.com", maps: "https://maps.google.com", calendar: "https://calendar.google.com",
  drive: "https://drive.google.com", linkedin: "https://www.linkedin.com", reddit: "https://www.reddit.com",
  twitter: "https://x.com", x: "https://x.com", netflix: "https://www.netflix.com", chatgpt: "https://chatgpt.com",
};
const NAMES: Record<string, string> = { youtube: "YouTube", github: "GitHub", linkedin: "LinkedIn", chatgpt: "ChatGPT", gmail: "Gmail" };
const FOLDERS = ["downloads", "documents", "desktop", "pictures"];
const UNIT: Record<string, number> = { second: 1, sec: 1, minute: 60, min: 60, hour: 3600, hr: 3600 };
const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, sixty: 60 };

const clean = (s: string) => s.trim().replace(/[.!?]+$/, "").replace(/^(please|hey jarvis|jarvis)[ ,]+/i, "").trim();
const cap = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());
const say = (s: string, card?: Turn["card"]): Turn => ({ type: "answer", say: s, card });

function fmtDuration(sec: number) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return [h && `${h} hour${h > 1 ? "s" : ""}`, m && `${m} minute${m > 1 ? "s" : ""}`, s && `${s} second${s > 1 ? "s" : ""}`].filter(Boolean).join(" ");
}

export interface ToolHost { onTimerDone: (message: string) => void; }

/** Returns a result when the request was handled locally, or null to let the assistant handle it. */
export async function runLocalTool(raw: string, host: ToolHost): Promise<Turn | null> {
  const t = clean(raw), low = t.toLowerCase();

  // Timers and reminders: "set a timer for 10 minutes", "remind me in 5 minutes to stretch"
  let m = low.match(/(?:set (?:a |an )?)?timer (?:for )?(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|sixty)(?: and a half)? ?(second|sec|minute|min|hour|hr)s?/);
  const rm = low.match(/remind me in (\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|sixty) (second|sec|minute|min|hour|hr)s? (?:to |about )?(.+)/);
  if (m || rm) {
    const g = (rm || m)!;
    const n = /^\d+$/.test(g[1]) ? parseInt(g[1], 10) : NUM[g[1]] ?? 1;
    const secs = n * UNIT[g[2]];
    if (secs <= 0 || secs > 86400) return say("I can set timers up to 24 hours.");
    const what = rm ? rm[3] : "";
    setTimeout(() => host.onTimerDone(what ? `Reminder: ${what}` : `Your timer for ${fmtDuration(secs)} is done.`), secs * 1000);
    return say(what ? `Okay, I'll remind you in ${fmtDuration(secs)}.` : `Timer set for ${fmtDuration(secs)}.`);
  }

  // Clipboard: read it back, copy something, or let the assistant work on it
  if (/^(what'?s|what is) (on|in) my clipboard|^(read|show|paste) (me )?my clipboard/.test(low)) {
    const c = ((await invoke("read_clipboard").catch(() => "")) as string).trim();
    return c ? say("Here's what's on your clipboard.", { title: "Clipboard", text: c.slice(0, 1500) }) : say("Your clipboard is empty.");
  }
  m = t.match(/^copy (.+?) (?:to|onto) (?:my |the )?clipboard$/i);
  if (m) { await invoke("write_clipboard", { text: m[1] }); return say("Copied."); }
  if (/\b(clipboard)\b/.test(low) && /^(summari[sz]e|explain|translate|rewrite|fix|proofread|shorten|reply to)/.test(low)) {
    const c = ((await invoke("read_clipboard").catch(() => "")) as string).trim();
    if (!c) return say("Your clipboard is empty.");
    return { type: "forward", say: undefined, error: undefined, args: { utterance: `${t.replace(/\b(my|the) clipboard\b/i, "this text")}:\n\n${c.slice(0, 6000)}` } };
  }

  // Folders: "open downloads", "show my documents folder"
  m = low.match(/^(?:open|show) (?:my |the )?(downloads|documents|desktop|pictures)(?: folder)?$/);
  if (m && FOLDERS.includes(m[1])) { await invoke("open_folder", { which: m[1] }); return say(`Opening ${m[1]}.`); }

  // Web search: "search for cheap flights", "google dark mode css"
  m = t.match(/^(?:search(?: the web)?(?: for)?|google|look up) (.+)$/i);
  if (m) { await invoke("open_url", { url: `https://www.google.com/search?q=${encodeURIComponent(m[1])}` }); return say(`Searching for ${m[1]}.`); }

  // Open a site or an app: "open youtube", "open github.com", "launch spotify"
  m = t.match(/^(?:open|launch|start) (.+)$/i);
  if (m) {
    const target = m[1].replace(/^(the|my) /i, "").replace(/ (app|website|site)$/i, "").trim();
    const key = target.toLowerCase();
    if (SITES[key]) { await invoke("open_url", { url: SITES[key] }); return say(`Opening ${NAMES[key] || cap(key)}.`); }
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(target)) { await invoke("open_url", { url: `https://${target}` }); return say(`Opening ${target}.`); }
    try { await invoke("open_app", { name: cap(target) }); return say(`Opening ${cap(target)}.`); }
    catch { return say(`I couldn't open ${cap(target)}.`); }
  }
  return null;
}
