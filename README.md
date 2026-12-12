# FormPulse AI

**Live App:** **https://hiak-harsha.github.io/Formpulse-AI/**

**An evidence-based gym form coach, dynamic routine tracker, and double-progression PWA.**

## Purpose

Most workout loggers only record numbers (`weight × reps`) without checking **how** you performed the lift. Adding weight onto sloppy reps—cut squat depth, bounced eccentrics, or shrugged lateral raises—leads to stalled progress and joint pain.

**FormPulse AI** solves this by combining:
1. **On-Device AI Camera & Video Form Checking** — Uses MediaPipe Pose (`@mediapipe/tasks-vision`) directly in your browser (zero video leaves your device) to measure joint angles, eccentric tempo, and movement faults in real time.
2. **Form-Gated Double Progression** — Only recommends adding weight (`+2.5 kg` or `+1–2 kg/DB`) when you hit the top of your target rep range **with `>= 85%` clean form**.
3. **Zero-Confusion Exercise Reference Guides** — Every exercise card includes its own 1-to-1 cropped anatomical diagram, continuous multi-view motion scrubber (`Side` & `Front` views), real-human Start/Peak photos across 873 exercises, and 1-tap alternatives.
4. **Dynamic Routine Support** — Pre-loaded with a verified 4-Day Upper/Lower + Saturday Athletic/Oblique Finisher program, and supports uploading any `.txt`, `.md`, `.csv`, or `.json` workout plan.

---

## Visual Form Reference Examples

| Chest & Pressing Mechanics | Squat & Quad Mechanics |
|---|---|
| ![Chest Mechanics](public/diagrams/chest.jpg) | ![Quads Mechanics](public/diagrams/quads.jpg) |

| Posterior Chain Mechanics | Back Pulling Mechanics |
|---|---|
| ![Posterior Chain Mechanics](public/diagrams/posterior.jpg) | ![Back Mechanics](public/diagrams/back.jpg) |

---

## Key Features

- **AI Camera Coach (`CameraCoach.tsx`):**
  - Live webcam/phone camera (front/rear switch) + **Upload Gym Video** mode.
  - Real-time skeleton overlay, joint angle HUD, eccentric timer, per-rep breakdown pills, and Web Speech API voice cues.
- **Gym-Floor Workout Logger (`WorkoutView.tsx`):**
  - Top header **Rest Timer presets (`60s` / `90s` / `2m` / `3m`)** with audio chime.
  - 1-tap `-` / `+` steppers for weight and reps, `<6h Sleep` autoregulation mode, and 1-tap exercise alternatives.
- **6-Pack & Lean-Gain Analytics (`AnalyticsView.tsx`):**
  - 7-day rolling morning weight average and weekly gain-rate feedback (`0.15–0.30 kg/wk` target).
  - Weekly fractional set volume tracker across all 12 muscle groups (`1.0` direct + `0.5` indirect).
- **Local-First Privacy (No Database Required):**
  - All workout logs, body metrics, and custom routines are stored locally in `localStorage` with 1-click JSON **Export / Import** backup—no account or external database needed.

---

## Tech Stack

- **Frontend:** React 19 + TypeScript + Vite
- **Computer Vision:** `@mediapipe/tasks-vision` (PoseLandmarker)
- **Icons:** `lucide-react`
- **Testing:** Vitest (`npm test`)
- **Deployment:** GitHub Pages (`.github/workflows/deploy.yml`) or Vercel / Cloudflare Pages

---

## Quick Start

```bash
npm install
npm run dev
```

## Build & Test

```bash
npm test
npm run build
```

## License

MIT License — see [LICENSE](LICENSE) for details.
