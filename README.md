# Flappy Bird

A polished, zero-dependency HTML5 Canvas Flappy Bird arcade game built directly on top of the repository's original pixel-art sprites and sound effects.

![Flappy Bird Screenshot](./screenshot.png)

## Features

- **Authentic Original Assets**: Uses all 26 sprites in `sprites/` (day & night backgrounds, scrolling base, green & red pipes, yellow/blue/red birds, `0–9` score digits, `message.png` logo/`Get Ready!`/tap hint slices, and `gameover.png`) and all 5 sound effects in `audio/` (`wing`, `point`, `hit`, `die`, `swoosh`).
- **Complete State Machine**: Main Menu → Ready to Play → Active Gameplay → Paused (with optional 3-2-1 resume countdown) → Game Over → Results / Score Summary → Instant Restart.
- **Crisp Physics & Fair Collisions**: Fixed-timestep `120 Hz` physics loop with velocity-mapped bird tilt, flap squash-and-stretch, forgiving circular hitbox, ceiling clamp, hit-stop impact punch, and reachable procedural pipe generation.
- **Progressive Difficulty & Modes**:
  - **Easy**: Wider gaps and gentler gravity/speed.
  - **Normal**: Classic arcade Flappy Bird tuning.
  - **Hard**: Tighter gaps, faster ramp, and gentle moving pipes after 10 points.
- **Visual Polish**:
  - Smooth day ↔ night crossfade cycle (Auto every 15 pipes, or locked to Day / Night).
  - Auto / Green / Red pipe colors.
  - Drifting daylight clouds, twinkling night stars, ground shadow under the bird, pixel particles, feather puffs, score sparkles, milestone callouts, and confetti on new best scores.
  - Live **BEST** dashed marker line on the pipe matching your previous best score for the active difficulty.
  - Respects OS `prefers-reduced-motion` (with an in-game override).
- **Audio Engine**: Web Audio API playback with `.ogg` primary and `.wav` fallback for Safari/compatibility, trimmed silence envelopes, anti-overlap cooldowns, master mute, SFX volume slider, and optional UI click sounds.
- **Persistent Local Records**: Saves settings, best scores per difficulty, total games/pipes, average score, longest flight time, best streak, medal counts (Bronze `10`, Silver `20`, Gold `30`, Platinum `40`), and top 10 local runs in `localStorage` (with safe fallback if storage is unavailable and confirmed Reset Data). No account or backend is required.
- **Responsive & Accessible**: Crisp `9:16` DPR-aware pixel-art scaling for desktop and mobile (including notch safe-area insets), `44×44` touch targets on coarse pointers, native `<dialog>` modals, screen-reader live announcements, and keyboard focus indicators.

## Controls

| Action | Controls |
| --- | --- |
| **Flap / Start** | Tap, Click, `Space`, `↑`, or `W` |
| **Pause / Resume** | `P` or `Esc` |
| **Quick Restart** | `R` |
| **Mute / Unmute** | `M` |

The game also pauses automatically when the browser tab becomes hidden or loses focus during active gameplay.

## Running Locally

No build step or npm dependencies are required. Because ES modules and Web Audio require HTTP rather than `file://`, serve the repository directory with any static web server:

```bash
# Python 3
python3 -m http.server 8000

# or Node.js
npx serve .
```

Then open `http://localhost:8000` in your browser.

## Testing

Core physics, procedural pipe generation, difficulty scaling, collision detection, medal logic, and storage persistence have zero-dependency Node.js unit tests:

```bash
node --test tests/game-logic.test.mjs
```

## Project Structure

```text
├── index.html              # Semantic HTML shell, 9:16 stage, HUD, menus, and native <dialog> modals
├── manifest.webmanifest    # Web app manifest for mobile installability
├── css/
│   └── styles.css          # Pixel-arcade styling matching the sprite palette
├── js/
│   ├── main.js             # Entry point, input bindings, resize, and app lifecycle hooks
│   ├── constants.js        # Logical dimensions, difficulty presets, sprite slices, defaults
│   ├── assets.js           # Preloader for all 26 original sprites
│   ├── audio.js            # Web Audio SFX engine using all 5 original audio files
│   ├── storage.js          # Versioned localStorage persistence for settings and local records
│   ├── physics.js          # Pure testable physics, pipe generation, collision, and medals
│   ├── particles.js        # Bounded pixel particle and floating callout system
│   ├── renderer.js         # DPR-aware Canvas 2D pixel-art renderer
│   ├── game.js             # Fixed-timestep game loop and state machine
│   └── ui.js               # Accessible DOM UI and modal dialog controller
├── tests/
│   └── game-logic.test.mjs # Unit tests (run with node --test)
├── sprites/                # Original Flappy Bird sprites (preserved unchanged)
├── audio/                  # Original Flappy Bird audio files (preserved unchanged)
├── favicon.ico             # Existing favicon
├── screenshot.png          # Existing preview screenshot
└── LICENSE                 # Existing MIT license
```

## External Configuration

None required. The game runs completely client-side with zero API keys, credentials, or external backend dependencies.

## License

MIT License — see [LICENSE](./LICENSE). Original asset pack copyright (c) 2019 Samuel Custodio.
