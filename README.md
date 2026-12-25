# 🎯 Tic-Tac-Pop!

> A colorful, juicy, mobile-first Tic-Tac-Toe arcade game built to be irresistible from the first tap — and architected to become a native mobile app.

### 🕹️ Play Live Now
👉 **[https://navneet066.github.io/tic-tac-toe/](https://navneet066.github.io/tic-tac-toe/)**

*(Works great in iOS Safari, Android Chrome, and desktop browsers — tap **Add to Home Screen** to install it as a full-screen offline PWA!)*

---

## ✨ What Makes It Fun

- **Instant Play on Landing** — No menus or friction. Tap any tile and jump right in!
- **4 Exciting Game Modes**:
  - **🎯 Classic 3×3** — Timeless showdown with juicy animations and win streaks.
  - **♾️ Infinity Twist** — Max **3 marks** per player on the board! Placing your 4th mark vanishes your oldest (wobbling `⏳`) mark. **Zero draws ever!**
  - **🟦 Mega 4×4** — Expanded 16-tile arena where 4-in-a-row wins.
  - **⚡ Speed Blitz** — 5-second shot clock per turn with rising countdown ticks.
- **✨ Tactical Power-Ups** *(toggle ON/OFF anytime, 1 each per match)*:
  - **💣 Bomb** — Blast an unshielded opponent mark off the board (uses turn).
  - **🔄 Swap** — Trade one of your marks with an unshielded opponent mark (uses turn).
  - **🛡️ Shield** — Lock one of your marks against Bombs & Swaps (free bonus action!).
- **🌐 Real-Time Online Multiplayer Rooms:**
  - Create a private room with a short 6-character **Room ID** (e.g. `K7M9P2`) and 1-tap **Shareable Link** (`?room=K7M9P2`).
  - Friends tap the link on their mobile browser (WhatsApp, iMessage, SMS) to join instantly and play live — supporting **all 4 modes**, **Power-Ups**, **alternating-starter Rematches**, and **floating emoji reactions** (`🔥`, `😂`, `😱`, `👏`).
  - Zero backend required: powered by a dependency-free dual-broker **MQTT-over-WSS** transport (`EMQX` + `HiveMQ` failover) that works reliably across mobile 4G/5G and Wi-Fi networks.
- **Expressive Opponents:**
  - **🐣 Sunny (Chill AI)** — Playful, friendly, great for casual rounds.
  - **🦊 Tricky (Clever AI)** — Spots forks, drops cheeky one-liners, and uses Power-Ups.
  - **🤖 Turbo (Unbeatable AI)** — Minimax / Alpha-Beta engine across Classic, Infinity FIFO, and 4×4.
  - **👥 2-Player Pass & Play** — Battle a friend on the same phone or tablet.
- **Colorful Themes & Piece Skins**:
  - **4 Curated Palettes**: *Pop Citrus*, *Berry Carnival*, *Matcha Arcade*, *Ocean Fiesta*.
  - **5 Piece Packs**: *Classic Pop*, *Cosmic (🚀/🪐)*, *Snack Fight (🍕/🍩)*, *Cute Pets (🐱/🐶)*, *Fire & Ice (🔥/❄️)*.
- **Juice & Tactile Polish**:
  - Synthesized Web Audio sound effects (zero MP3 bloat, works offline) + mobile haptic pulses.
  - 60fps canvas confetti & spark bursts on taps, power-ups, and wins.
  - Animated SVG winning line, 8 unlockable Trophies 🏆, Undo, and native mobile Share button.

---

## 📱 Built for a Future Native Mobile App

The codebase is intentionally **zero-build, modular, and framework-agnostic** so packaging it into an iOS & Android app later is effortless:

```text
├── index.html              # Mobile-first semantic UI + safe-area-inset support
├── manifest.webmanifest    # Installable PWA manifest
├── sw.js                   # Offline-first Service Worker
├── css/styles.css          # Tactile design tokens & 4 color themes
├── js/
│   ├── engine.js           # Pure, DOM-free game rules & state engine (reusable in React Native / Capacitor)
│   ├── ai.js               # Pure Minimax / Alpha-Beta AI + Power-Up tactics
│   ├── sound.js            # Web Audio synth + Haptics hook (drop-in for @capacitor/haptics)
│   ├── storage.js          # Abstracted persistence adapter (drop-in for @capacitor/preferences)
│   ├── skins.js            # Themes, piece packs & trophies catalog
│   ├── confetti.js         # Lightweight 60fps canvas particle engine
│   └── app.js              # Web UI controller
└── tests/engine.test.mjs   # Automated Node.js unit test suite
```

### Quick Path to iOS & Android with Capacitor
When you're ready to ship to the App Store & Google Play:
```bash
npm init -y
npm install @capacitor/core @capacitor/cli @capacitor/haptics @capacitor/preferences @capacitor/share
npx cap init "Tic-Tac-Pop" "com.navneet066.tictacpop" --web-dir .
npx cap add ios && npx cap add android
npx cap sync
```

---

## 🧪 Running Tests Locally

Requires Node.js 20+:
```bash
node --test tests/engine.test.mjs
```

Serve locally for development:
```bash
npx serve .
```
