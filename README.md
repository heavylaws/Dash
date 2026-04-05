# ⚡ DASH

> A high-performance 3D musical endless runner — built with Three.js and the Web Audio API.

![DASH Banner](https://img.shields.io/badge/status-Phase%201%20Complete-brightgreen?style=for-the-badge)
![Three.js](https://img.shields.io/badge/Three.js-r160-blue?style=for-the-badge&logo=threedotjs)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?style=for-the-badge&logo=vite)
![License](https://img.shields.io/badge/license-ISC-lightgrey?style=for-the-badge)

---

## 🎮 What is DASH?

DASH is a **synthwave-inspired 3D endless runner** where the world is alive with music. Every obstacle, beat drop, and particle burst is synchronized to a **procedurally generated soundtrack** — no audio files needed, the game composes its own music from scratch using the Web Audio API.

Run. Jump. Slide. Survive. And feel the beat.

---

## ✨ Features

- 🎵 **Procedural Music** — Full synthwave tracks (kick, snare, bass, melody, pads) generated at runtime
- 🌍 **Infinite Procedural World** — Lane-based track with difficulty scaling, obstacles, coins, and power-ups
- 🎯 **Beat-Reactive Visuals** — The world pulses, camera shakes, and particles fire on the beat
- 🛡️ **Power-Ups** — Shield, Coin Magnet, Score Multiplier
- 📈 **Full Progression System** — XP, levels, persistent save, shop, upgrades, and 10 achievements
- 📱 **Mobile-First Controls** — Swipe gestures + keyboard support
- 🎨 **Synthwave Aesthetic** — Dark neon visuals with a glowing grid, star field, and particle effects

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18+
- npm

### Install & Run

```bash
npm install
npm run dev
```

Open your browser at `http://localhost:5173`.

### Build for Production

```bash
npm run build
npm run preview
```

---

## 🏗️ Architecture

```
src/
├── engine/
│   ├── Game.js              # Central orchestrator & state machine
│   ├── AudioManager.js      # Procedural music + SFX
│   ├── InputManager.js      # Keyboard + touch input
│   ├── Clock.js             # Delta time + time-scale
│   └── ObjectPool.js        # Generic object pooling
├── player/
│   └── Player.js            # Movement, power-ups, collider
├── world/
│   └── WorldGenerator.js    # Procedural track generation
├── progression/
│   └── ProgressionManager.js # XP, shop, achievements, save/load
└── vfx/
    ├── ParticleSystem.js    # Burst + beat particles
    └── EnvironmentFX.js     # Background grid, stars, neon orbs
```

---

## 📊 Development Progress

See **[PROGRESS.md](./PROGRESS.md)** for a detailed breakdown of what's done and what's planned.

**Current Status: Phase 1 — Core Engine complete ✅**

| Phase | Status |
|-------|--------|
| Phase 1 — Core Engine | ✅ Complete |
| Phase 2 — Polish & Mobile Optimization | 🔄 Planned |
| Phase 3 — Multiplayer | 🔮 Future |

---

## 🕹️ Controls

| Action | Keyboard | Mobile |
|--------|----------|--------|
| Move Left | `←` / `A` | Swipe Left |
| Move Right | `→` / `D` | Swipe Right |
| Jump | `↑` / `W` / `Space` | Swipe Up |
| Slide / Duck | `↓` / `S` | Swipe Down |
| Pause | `Escape` | — |

---

## 📄 License

ISC © 2026
