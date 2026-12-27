# JARVIS for laptop

A voice assistant that lives behind a hotkey on macOS and Windows: a frosted-glass panel with the JARVIS orb.
Same brain as [JARVIS Mobile](https://github.com/rathodpratham15/jarvis-mobile): the same Flask backend (Meta Muse Spark, Muse Voice Transcribe, SAM, ElevenLabs).

Status: early. The web UI (voice in, answer cards, voice out) works in a browser; the Tauri desktop shell is next.

## What it can do on the laptop (no model call needed)
- "open Spotify", "open the Notes app", "open youtube", "open github.com"
- "search for cheap flights"
- "set a timer for 10 minutes", "remind me in 5 minutes to stretch" (the panel pops up and speaks when it fires)
- "what's on my clipboard", "copy hello to clipboard", "summarize my clipboard"
- "open downloads" (also documents, desktop, pictures)

Everything else (questions, weather, and so on) goes to the backend.

## Run the UI in a browser
```
npm install
JARVIS_BACKEND=http://localhost:5050 npm run dev   # or leave it unset to use localhost:5050
```
Open http://localhost:1420. The backend lives in the jarvis-mobile repo (`backend/`).

## Roadmap
1. Tauri 2 shell: global hotkey, floating panel, macOS vibrancy / Windows acrylic, hide on Esc or blur
2. ~~Desktop tools: open apps, timers, web, clipboard, folders~~ (done; Windows untested)
3. Screen-aware answers via screenshot
4. Operate apps through the OS accessibility APIs

MIT licensed.
