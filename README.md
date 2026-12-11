# Temple Run — Endless Runner

<p align="center">
  <img src="./public/man.gif" alt="Temple Runner Animation" width="120" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="./public/birds.gif" alt="Flying Birds Animation" width="140" />
</p>

<p align="center">
  <a href="https://easy-run.vercel.app/">
    <img src="https://img.shields.io/badge/Play%20Live-easy--run.vercel.app-f59e0b?style=for-the-badge&logo=vercel&logoColor=11151c" alt="Play Live on Vercel" />
  </a>
</p>

**Play Online:** **[https://easy-run.vercel.app/](https://easy-run.vercel.app/)**

An endless 2D temple runner built with React, TypeScript, and Vite. Dash across ancient temple grounds, leap over stone pillars and totems, snatch floating golden coins, and chain mid-air double jumps as the speed intensifies.

---

## Visual Preview

<p align="center">
  <img src="./public/ground.png" alt="Temple Run Stage Backdrop" width="760" />
</p>

| Runner Sprite | Sky Ambience |
| :---: | :---: |
| <img src="./public/man.gif" alt="Runner Character GIF" width="96" /> | <img src="./public/birds.gif" alt="Flying Birds GIF" width="140" /> |
| Animated sprint & mid-air jumps | Ambient sky flock across the temple |

---

## Features

- **60fps Physics Engine**: Powered by `requestAnimationFrame` delta-time simulation with smooth gravity, jump buffering, and clean obstacle despawning.
- **Three Difficulty Modes**: Choose between **Easy**, **Normal**, and **Hard** right from the start showcase or after a run.
- **Double Jump & Fast Drop**: Chain a second jump in mid-air to clear tall pillars or grab high coins, and fast-drop between tight gaps.
- **Collectibles & Milestones**: Grab golden relic coins (`+5` points) and unlock milestone alerts every 10 cleared pillars.
- **Per-Mode Best Scores**: Automatically saves your highest score separately for Easy, Normal, and Hard in `localStorage`.
- **Synthesized Web Audio SFX**: Built-in jump, double-jump, coin pickup, milestone, and game-over sound effects with a quick Mute toggle (`M`).
- **Desktop & Mobile Ready**: Full keyboard support, tap-anywhere jumping, and dedicated on-screen **Jump** / **Drop** touch controls.
- **PWA Support**: Configured with `vite-plugin-pwa` for auto-updating assets and fast repeat loads.

---

## Difficulty Modes

| Mode | Pace | Obstacles | Pillar Points |
| :--- | :--- | :--- | :---: |
| **Easy** | Relaxed speed (`310` → `540` px/s) | Wide spacing, gentle ramp-up | `+1` |
| **Normal** | Balanced speed (`390` → `760` px/s) | Stone & tall totems, occasional paired pillars | `+1` |
| **Hard** | Fast speed (`485` → `960` px/s) | Tight gaps, frequent paired pillars | `+2` |

*Golden relic coins award **+5 points** in every mode.*

---

## Controls

| Action | Keyboard | Mouse / Touch |
| :--- | :--- | :--- |
| **Start / Play Again** | `Space` or `Enter` | Click **Start Game** / **Play Again** |
| **Jump & Double Jump** | `Space`, `↑`, or `W` | Tap anywhere on stage or **Jump** button |
| **Fast Drop (Mid-Air)** | Hold `↓` or `S` | Hold **Drop** button |
| **Pause / Resume** | `P` or `Esc` | Click **Pause** / **Resume** |
| **Mute / Unmute Sound** | `M` | Click **Sound On / Off** |

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite
- **Graphics & Loop:** `requestAnimationFrame` 2D physics + GPU-composited `translate3d` rendering
- **Audio:** Web Audio API synthesizer (`src/utils/sound.ts`)
- **PWA & Hosting:** `vite-plugin-pwa`, Vercel (`vercel.json`)

---

## Local Development

### Prerequisites

- **Node.js** `18+` (Node 22 recommended)
- **npm**

### Setup & Run

```bash
# 1. Clone the repository
git clone https://github.com/developerofjavaking-glitch/temple-run-test-000777.git
cd temple-run-test-000777

# 2. Install dependencies
npm install

# 3. Start the development server (http://localhost:3000)
npm run dev
```

### Other Scripts

```bash
# Type-check and create production build in ./dist
npm run build

# Run ESLint checks
npm run lint

# Preview the production build locally
npm run preview
```

---

## Deploying to Vercel

This project includes a preconfigured [`vercel.json`](./vercel.json) with Vite framework settings and SPA rewrites so it deploys cleanly with zero extra configuration.

### Option 1: Deploy via Vercel Dashboard (Recommended)

1. Push your repository to **GitHub**, **GitLab**, or **Bitbucket**.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. Verify the build settings (auto-detected from `vercel.json`):
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Click **Deploy**. Your live app will be available at your Vercel URL (e.g., [https://easy-run.vercel.app/](https://easy-run.vercel.app/)).

### Option 2: Deploy via Vercel CLI

```bash
# Install Vercel CLI globally
npm install -g vercel

# Login to your Vercel account
vercel login

# Deploy to preview
vercel

# Deploy to production
vercel --prod
```

---

## Project Structure

```text
├── public/
│   ├── birds.gif        # Animated sky birds sprite
│   ├── ground.png       # Temple background artwork
│   └── man.gif          # Animated runner sprite
├── src/
│   ├── utils/
│   │   └── sound.ts     # Web Audio API sound effects
│   ├── App.tsx          # Game engine, modes, HUD, and UI screens
│   ├── index.css        # Layout, animations, and responsive styles
│   └── main.tsx         # Application entry point
├── index.html           # Fonts and document metadata
├── package.json         # Dependencies and npm scripts
├── vercel.json          # Vercel build and SPA routing config
└── vite.config.ts       # Vite and PWA configuration
```
