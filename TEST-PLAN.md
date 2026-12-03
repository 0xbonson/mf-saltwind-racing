# SALTWIND — QA, Tuning & Release Test Plan

## 1. Purpose and Test Scope
This document defines the verification checklist, quantitative budgets, deterministic visual checks, and release gates for **SALTWIND - The Night Run**.
All checks target the static browser bundle under `game/`, the local Node 22 development server (`serve.ts`), the staging packager (`main.ts`), and the deterministic screenshot manifest (`shots.json`).
Tests assume zero external network dependencies and zero build tooling: every JavaScript module under `game/src/` must execute directly in modern evergreen browsers over local HTTP.

---

## 2. Launch Checklist: Fresh Clone & Local Server
Execute this sequence from a clean repository clone before running gameplay or visual suites.

1. **Runtime & Toolchain Pre-flight**
   - Verify Node.js `>= 22.6` (or Node 22 LTS with native erasable TypeScript support) via `node -v`.
   - Confirm zero `node_modules` or build step is required; `serve.ts` and `main.ts` rely exclusively on Node built-ins (`node:fs`, `node:http`, `node:path`, `node:url`, `node:crypto`).
   - Verify repository tree integrity: `game/index.html` exists at the root of `game/`, `game/src/` contains all 13 ES modules (`ai.js`, `audio.js`, `camera.js`, `car.js`, `config.js`, `hud.js`, `input.js`, `main.js`, `race.js`, `render.js`, `rng.js`, `shots.js`, `track.js`), and no symlinks or hidden special files exist inside `game/`.
   - Confirm static payload footprint under `game/` is ~85,915 bytes across 15 filesystem entries (`game/`, `game/index.html`, `game/src/`, and 13 `.js` files).

2. **Local Static Server (`serve.ts`) Verification**
   - Start `node serve.ts` (default port `8080`) and verify stdout logs `game/ is on http://localhost:8080`.
   - Test custom port flag `node serve.ts --port 9090` and verify stdout logs `game/ is on http://localhost:9090`; test invalid port fallback (e.g., `--port 99999` or `--port abc`) reverts cleanly to `8080`.
   - Confirm server binds strictly to `127.0.0.1` (loopback only).
   - Verify HTTP response headers on `GET /` and `GET /src/main.js`:
     - Status `200 OK`
     - `content-type: text/html; charset=utf-8` for `.html`
     - `content-type: text/javascript; charset=utf-8` for `.js`
     - `cache-control: no-store` on every `200` response
     - Exact `content-length` matching file byte size
   - Verify security & error paths on `serve.ts`:
     - `GET /../serve.ts` or normalized traversal outside `game/` returns `403 forbidden` (or never serves files outside `game/`).
     - `GET /missing-file.js` returns `404 not found`.
     - Malformed percent-encoding (`GET /%E0%A4%A`) returns `400 bad request`.

3. **Initial Page Load & Boot Smoke Check**
   - Open `http://localhost:8080/` in a clean browser profile with DevTools open.
   - Confirm zero console errors, zero uncaught promise rejections, and zero failed network requests (`>= 400`).
   - Confirm `window.__saltwind` is populated with `cars` (length 4), `track` (closed spline with 8 checkpoints), `camera`, `race` (`phase: 'title'`), and `rng`.
   - Confirm `<canvas id="game">` is mounted, receives focus on click, and `<p id="status" role="status" aria-live="polite">` reads `"Saltwind. Press Enter to race."`.

4. **Packaging Gate Check (`main.ts`)**
   - Run `MAKEFUN_OUTPUT_DIR=/tmp/saltwind-out node main.ts` when validating release packaging.
   - Verify exit code `0` and generation of `/tmp/saltwind-out/dossier.json` alongside copied `game/` and `screenshots/`.
   - Confirm all caps in `main.ts` pass: `text_max_bytes <= 163840`, `screenshots.max <= 4`, `screenshots.max_bytes <= 262144`, `game_max_files <= 993`, `game_max_bytes <= 50331648`, and `game_path_max_bytes <= 1000`.

---

## 3. Controls & Browser Acceptance Checks

### 3.1 Input Mapping & Action Semantics
Verify every control defined in `game/src/input.js` (`GAME_KEYS`) against live state on `window.__saltwind` and visual feedback:

| Input | Code(s) | Mode | Expected Behavior & Observable Outcome |
| :--- | :--- | :--- | :--- |
| Throttle | `KeyW`, `ArrowUp` | Held | `controls().throttle === 1`; car accelerates at `318 u/s^2` up to `430 u/s` (`292 km/h` display) when not braking. |
| Brake / Reverse | `KeyS`, `ArrowDown` | Held | `controls().brake === 1`; decelerates at `540 u/s^2` when `vLong > 4`, then reverses at `170 u/s^2` up to `-105 u/s` (`71 km/h`). |
| Both Throttle + Brake | `W`+`S` / `Up`+`Down` | Held | Brake overrides throttle (`stepCar` applies `-Math.sign(vLong || 1) * 540 * dt`), preventing burnout lockups. |
| Steer Left / Right | `KeyA`/`ArrowLeft`, `KeyD`/`ArrowRight` | Held | `steer` is `-1`, `0`, or `+1`; opposing keys cancel to `0`. Steering authority ramps linearly with `min(1, |vLong| / 90)` and flips sign in reverse (`vLong < -2`). |
| Handbrake / Drift | `Space` | Held | Multiplies `steerRate` (`2.7 rad/s`) by `1.65` (`4.455 rad/s`) and lowers lateral grip from `8.5` to `1.55`, initiating drift when `speed > 75` and `|vLat| > 18`. |
| Nitro | `ShiftLeft`, `ShiftRight` | Held | Activates when `nitro > 0.4` and `vLong > 8`; adds `470 u/s^2`, raises speed ceiling from `430` to `478 u/s`, drains `31/s`, turns HUD bar cyan (`#6fe7dd`). |
| Confirm / Start | `Enter`, Canvas `pointerdown` | One-shot | Sets `ACTION_CONFIRM` (`1`); starts race from `title` or restarts from `finished`; ignored during `countdown`, `racing`, and `paused`. |
| Pause / Resume | `KeyP` | One-shot | Sets `ACTION_PAUSE` (`2`); toggles `paused` <-> `racing` or `countdown` via `pausedFrom`; ignored on `title` and `finished`. |
| Reset to Checkpoint | `KeyR` | One-shot | Sets `ACTION_RESET` (`4`); active only when `race.phase === 'racing'`; repositions player to `lastCheckpointS` at `offset = 0`, `speed = 0`. |
| Mute Toggle | `KeyM` | One-shot | Sets `ACTION_MUTE` (`8`); toggles WebAudio mute state in any `run()` phase and updates `#status` (`"Sound on."` / `"Muted."`). |

### 3.2 Browser Acceptance Matrix
Run the acceptance checks across the target desktop browser matrix:

| Browser | Minimum Version | Graphics & Canvas 2D Checks | Input & Focus Checks | Audio & Accessibility Checks |
| :--- | :--- | :--- | :--- | :--- |
| Chromium / Chrome | Latest Stable (`>= 128`) | `1280x720` 2D context renders gradients, `screen` composite lighthouse beam & speed lines, `shadowBlur` glows without banding. | `Space`, `Arrow*`, `Enter` call `preventDefault()`; canvas `pointerdown` focuses `#game` without scrollbars. | `AudioContext` initializes cleanly on first `KeyM`; `#status` live region updates text on state changes. |
| Firefox | Latest Stable (`>= 128`) | Verify `ctx.arcTo` rounded panels (`hud.js:15-24`), dashed center line, and multi-car `shadowBlur` stay within 16.67 ms budget. | Verify `KeyP`/`KeyM`/`ShiftLeft` key codes fire identically and `blur` clears `held` set on window switch. | Verify `setTargetAtTime` frequency/gain smoothing produces zero clicks or crackling on unmute/mute. |
| Safari (macOS) | Latest Stable (`>= 17`) | Verify fallback font metrics (`"Trebuchet MS", "Avenir Next"`) do not clip `SALTWIND` title, `THE FIELD`, or `CLASSIFICATION` rows. | Verify `Arrow*` and `Space` do not trigger Safari viewport bounce/scroll and `pointerdown` grants focus. | Verify `AudioContext || webkitAudioContext` unlocks on `KeyM` keystroke and suspends cleanly on second `KeyM`. |

---

## 4. Full Three-Lap Race Test Matrix
Play a complete 3-lap race (`LAPS = 3`) from title screen through post-race restart and verify every row below.

| ID | Stage | Preconditions & Input | Expected State & Quantitative Outcome |
| :--- | :--- | :--- | :--- |
| `R-01` | **Title to Grid Start** | On `title` (`phase === 'title'`), press `Enter` or click canvas once. | `beginRace(world)` calls `resetGrid(world)`: `SALTWIND` spawns P4 at `s=98, offset=0, nitro=52`; `TIDE` P3 at `s=142, offset=0, nitro=66`; `MIRAGE` P1 at `s=178, offset=-24, nitro=66`; `DUNE` P2 at `s=178, offset=+24, nitro=66`. `particles`, `marks`, `confetti` lengths are `0`. `#status` reads `"Three laps. Go."`. |
| `R-02` | **Countdown Lockout** | Immediately after `R-01`, hold `KeyW` + `ShiftLeft` during `countdown`. | `race.phase === 'countdown'`; `race.countdown` counts down from `3.0` at `1/60 s` steps. HUD displays `3`, `2`, `1` with `"HOLD THE LINE"`. Player and AI cars remain stationary (`speed === 0`); nitro does not drain (`nitro === 52`). |
| `R-03` | **Launch & GO Banner** | Wait for `race.countdown <= 0` while holding `KeyW`. | `race.phase` flips to `'racing'`, `race.raceTime` resets to `0`, `lapStartTime = 0` for all 4 cars. HUD displays cyan `"GO"` and `"SALTWIND"` for `raceTime < 0.85 s`. Player accelerates from `0` toward `430 u/s` (`292 km/h`). |
| `R-04` | **Pack Start & Overtakes** | Drive Lap 1 through Turns 1–3; close within `175` units of AI rivals and pass `DUNE`, `TIDE`, and `MIRAGE`. | AI detects traffic within `190` units (`trafficGap < 175`) and shifts target lane by `±26` units. Passing rivals updates `car.progress = (lap - 1) * track.length + near.s` and re-sorts `THE FIELD` board live. At `P1`, HUD `POSITION` readout `1/4` turns gold (`#ffd166`). |
| `R-05` | **Car-to-Car Contact** | Rub side-by-side or rear-bump a rival buggy at `speed > 100`. | `collideCars` separates cars when center distance `< 34` (`2 * CAR.radius`), applies `0.55` relative normal impulse, triggers `camera.shake >= 0.22`, and spawns `5` `#ffd28a` sparks at midpoint. Neither car tunnels or pins permanently. |
| `R-06` | **Wall Scrub & Bounce** | Scrape outer curbs (`|offset| > 74`) and hit outer barrier (`|offset| > 85`). | Beyond `74`, car slows (`exp(-1.1 * dt)`) and emits `#c49b7b` sand dust every `0.06 s`. Beyond `85`, car clamps to `±85`, reflects normal velocity with `wallBounce = 0.34` and `0.8` tangential damping, shakes camera (`0.18 + speed/900`), and spawns `10` `#ffbd6a` sparks if `speed > 100`. |
| `R-07` | **Initiating & Sustaining Drift** | At `speed > 75` (`~51 km/h`), steer into dune hairpin/chicane while holding `Space` until `|vLat| > 18`. | `car.drifting === true`; `driftCharge` ramps at `0.62/s` toward `1.0`. After `0.29 s` (`driftCharge > 0.18`), speedometer label changes from `"SHIFT / NITRO"` to cyan `"DRIFT BOOST READY"` with progress bar underneath. Rear axle leaves twin dark skid marks (capped at `700`, pruning `80`) and emits dust + `#ffc66b` sparks every `0.035 s`. |
| `R-08` | **Drift Boost Release** | Release `Space` after `driftCharge > 0.18` (e.g., `0.5`–`1.0`). | `vLong` receives instant impulse `+150 * driftCharge` (`+75` to `+150 u/s`), `car.nitro` gains `+6 * driftCharge` (capped at `100`), `12` cyan `#6fe7dd` sparks spawn at car position, and `driftCharge` resets to `0`. |
| `R-09` | **Nitro Burn & Regen** | Hold `ShiftLeft` on start straight (`nitro > 0.4`, `vLong > 8`), drain to `0`, then release for `5 s`. | During burn: accel boosts by `+470 u/s^2`, top speed rises from `430` to `478 u/s` (`speedKmh` capped at `300` on arc dial, `THE FIELD` shows live `Math.round(speed * 0.68)`), nitro drains at `31/s` (~`3.2 s` full-to-empty), bar turns cyan. After release: regenerates at `2.4/s` (~`12` units in `5 s`) in amber (`#ffc857`). |
| `R-10` | **Pause & Resume (Racing)** | During `racing`, press `KeyP`, wait `3 s`, then press `KeyP` again. | On first `P`: `race.phase === 'paused'`, `pausedFrom === 'racing'`, `raceTime` freezes, all cars freeze, dark veil + `"PAUSED"` overlay appears, `#status` reads `"Paused."`. On second `P`: resumes exact `raceTime`, positions, velocities, and `nitro`; `#status` reads `"Racing."`. |
| `R-11` | **Pause & Resume (Countdown)** | Press `KeyP` at `countdown ≈ 1.8 s`, wait `2 s`, press `KeyP`. | `pausedFrom === 'countdown'`; countdown freezes cleanly on `2`; resuming continues countdown from `~1.8 s` without skipping directly to `racing` or resetting grid. |
| `R-12` | **Checkpoint Order & Anti-Shortcut** | Cross finish line (`s = 0`) immediately after reversing or skipping mid-lap checkpoints (`nextCheckpoint < 8`). | `checkCheckpoints` requires sequential `nextCheckpoint = 1..8` within `near.distance <= 18`, `|offset| <= 68`, longitudinal gap `<= 20`, and `speed >= 8`. Skipping a checkpoint does NOT increment `car.lap`. |
| `R-13` | **Reset to Checkpoint (`KeyR`)** | Drive past Checkpoint 3 (`s >= 3/8 * L`), stop or wedge against barrier, press `KeyR` during `racing`. | Player teleports to `lastCheckpointS` at track centerline (`offset = 0`), aligned to track tangent, `speed = 0`, `driftCharge = 0`, `shake >= 0.35`, `9` `#ffd28a` sparks, `"BACK ON THE LINE"` banner for `1.1 s`, `#status` reads `"Reset to the last checkpoint."`. |
| `R-14` | **Lap 1 -> Lap 2 -> Lap 3 Transitions** | Cross `s = 0` cleanly after clearing Checkpoint 7 (`nextCheckpoint === 8`) on Lap 1 and Lap 2. | `world.flash` sets to `0.35`; `lastLapTime` and `bestLapTime` populate in `MM:SS.cc` (`fmtTime`); `car.lap` increments to `2` (`"LAP 2 / 3"` for `1.4 s`) and `3` (`"FINAL LAP"` for `1.4 s`). `nextCheckpoint` resets to `1`. |
| `R-15` | **Finish & Classification** | Cross `s = 0` after Checkpoint 7 on Lap 3. | `player.finished = true`, `race.phase = 'finished'`, `race.results` populates all 4 entries sorted by `finishTime` then `progress`. `150` confetti particles spawn; modal displays `RACE COMPLETE`, `P1`–`P4` in gold/silver/bronze, `TOTAL TIME`, `BEST LAP`, `CLASSIFICATION`, and `"PRESS ENTER TO RACE AGAIN"`. |
| `R-16` | **Post-Finish Restart** | On `finished` screen, wait `3 s` (verifying confetti drifts down and camera glides), then press `Enter` or click canvas. | `beginRace(world)` clears all `150` confetti, clears skid marks/particles, resets `lap = 1`, `bestLapTime = null`, `totalTime = 0`, places all 4 buggies on grid, and enters fresh 3-second `countdown`. Repeat 3 consecutive restarts to confirm zero state leak. |

---

## 5. Deterministic `?shot=` Checks (`seed=5`)
Verify all four poses defined in `shots.json` via `?shot=<name>&seed=5`.
In every `?shot=` URL:
- `paintShot` in `game/src/main.js` must paint exactly 2 `requestAnimationFrame` draws and then set `window.__shotReady === true`.
- The live game loop (`run()`) must NOT run; `world.time` and car coordinates must remain frozen after `__shotReady` becomes `true`.
- Re-running the same URL twice with `seed=5` must yield identical `world` state and deterministic Mulberry32 scatter (`game/src/rng.js`).

### 5.1 `?shot=race&seed=5` (`screenshots/1-race.jpg`)
- **World / Console State**: `world.scene === 'race'`, `world.race.phase === 'racing'`, `world.time === 5.2`, `world.camera.zoom === 0.91`, `world.camera.shake === 0.24`, `world.particles.length === 60` (46 dust + 14 sparks).
- **Must Be Visible**:
  - Top-left `SALTWIND / NIGHT RUN` board: `LAP 2/3`, `POSITION 2/4` (white text, not gold), `LAP 0:31.42`, `BEST 0:30.18`.
  - Top-right `THE FIELD` board in order: `1 MIRAGE 154 km/h`, `2 SALTWIND 148 km/h` (highlighted cyan row), `3 DUNE 144 km/h`, `4 TIDE 146 km/h`.
  - Bottom-left `COASTAL CIRCUIT` minimap with closed ribbon loop, start line tick, and 4 colored car dots (cyan player dot with halo ring).
  - Bottom-right speedometer: `218` `KM/H` (`Math.round((148 / 0.68) * 0.68)` = `148`? Wait—verify exact math: `settleCar` passes `148 / KMH`, so `speed * KMH === 148`, speedometer displays **`148` `KM/H`**!), `NITRO` amber bar at `50%`, `SHIFT / NITRO` label, and subtle cyan `driftCharge` (`0.18`) bar below nitro.
  - Track scene: 4 buggies (`#7` cyan `SALTWIND` mid-pack with cyan player ring, `#3` coral `MIRAGE` ahead, `#9` amber `DUNE` trailing behind-right, `#4` violet `TIDE` further ahead-left), warm dust clouds behind pack, amber sparks, radial speed lines around viewport perimeter.

### 5.2 `?shot=drift&seed=5` (`screenshots/2-drift.jpg`)
- **World / Console State**: `world.scene === 'drift'`, `world.race.phase === 'racing'`, `world.time === 7.4`, `world.camera.zoom === 0.93`, `world.camera.shake === 0.66`, `world.marks.length === 148` (74 inner + 74 outer segments), `world.particles.length === 94` (58 dust + 36 sparks).
- **Must Be Visible**:
  - Top-left board: `LAP 2/3`, `POSITION 1/4` (gold `#ffd166`), `LAP 0:29.86`, `BEST 0:29.21`.
  - Top-right `THE FIELD`: `1 SALTWIND 196 km/h`, `2 MIRAGE 170 km/h`, `3 DUNE 168 km/h`, `4 TIDE 172 km/h`.
  - Bottom-right speedometer: `196` `KM/H`, amber `NITRO` bar near full (`94%`), cyan **`DRIFT BOOST READY`** label (`driftCharge = 0.88 > 0.18`), and 88%-width cyan drift-charge underline bar.
  - Track scene: Player `#7` pitched visibly sideways (`+0.58 rad` yaw) sweeping around the corner ahead of all 3 rivals, long twin dark rubber arcs curving through the apex, dense tan dust plume (`58` puffs), mixed cyan/amber sparks (`36` streaks), and coastal lighthouse beam sweeping across the upper track.

### 5.3 `?shot=finish&seed=5` (`screenshots/3-finish.jpg`)
- **World / Console State**: `world.scene === 'finished'`, `world.race.phase === 'finished'`, `world.time === 9.1`, `world.camera.zoom === 0.86`, `world.camera.shake === 0`, `world.confetti.length === 150`, `world.particles.length === 40`.
- **Must Be Visible**:
  - Backdrop beyond start/finish gantry: checkered finish line, `SALTWIND` cyan gantry sign, waving checkered flag, and 4 finished buggies just past the line (`FIN` status in `THE FIELD` top-right board).
  - Center results card (`RACE COMPLETE` / `SALTWIND NIGHT RUN`): silver `P2` headline (`#cfd6e6`), `TOTAL TIME 1:42.35`, `BEST LAP 0:31.82`.
  - `CLASSIFICATION` table: `1 MIRAGE 1:42.35`, `2 SALTWIND 1:43.72` (cyan highlighted border), `3 DUNE 1:45.09`, `4 TIDE 1:46.46` (note: check `stageResults` offset behavior documented in Section 11).
  - Pulsing prompt `"PRESS ENTER TO RACE AGAIN"` at card bottom and `150` multi-colored confetti rectangles scattered across the viewport (`y = 30..680`).

### 5.4 `?shot=title&seed=5` (`screenshots/4-title.jpg`)
- **World / Console State**: `world.scene === 'title'`, `world.race.phase === 'title'`, `world.time === 2.4`, `world.camera.zoom === 0.81`, `world.camera.shake === 0`, `world.particles.length === 0`, `world.marks.length === 0`.
- **Must Be Visible**:
  - Full-bleed dusk night sky with sunset radial glow, stars, ocean waves along the northern coast, lighthouse tower and sweeping beam, start/finish gantry with string lights, and all 4 buggies parked on the starting grid (`0` speed, no speed lines, no race HUD, no minimap, no speedometer).
  - Gradient title `"SALTWIND"`, amber subtitle `"THE NIGHT RUN"`, divider rule, `"Four salt-stained buggies. Three laps. One lighthouse."`.
  - 3x2 controls legend (`W / UP`, `S / DOWN`, `A D / ← →`, `SPACE`, `SHIFT`, `R / P / M`).
  - Pulsing `"PRESS ENTER TO RACE"`, tip line `"Best line: brake before the dunes, drift the chicane, trust the lighthouse."`, and bottom footer `"SALTWIND · an original coastal night race"`.

---

## 6. Performance, Memory, Canvas & Screenshot Budgets

| Category | Metric | Target Budget | Hard Failure Threshold | Source / Enforcement |
| :--- | :--- | :--- | :--- | :--- |
| **Frame Time** | CPU `frame()` duration (sim + 2D draw) on desktop | `<= 8.0 ms` avg, `<= 12.0 ms` p95 | `> 16.67 ms` p95 (`< 60 FPS`) | `STEP = 1/60` (`config.js:5`), `main.js:82-94` |
| **Frame Clamp** | Max catch-up delta after GC/tab stall | `<= 0.25 s` (`<= 15` steps) | Unbounded spiral-of-death loop | `Math.min((now - last) / 1000, 0.25)` (`main.js:85`) |
| **Entity Caps** | Active particles (`dust` + `spark`) | `<= 400` | `> 400` | `car.js:281` splice cap |
| **Entity Caps** | Active skid mark segments | `<= 700` (prunes `80`) | `> 780` or unbounded growth | `car.js:125` splice cap |
| **Entity Caps** | Active finish confetti | `<= 150` | `> 150` | `race.js:223` fixed loop |
| **Track Spline** | Precomputed centerline samples | `361` points (`15 * 24 + 1`) | Recomputed per frame | `createTrack()` runs once (`race.js:11`) |
| **Memory** | JS heap over 3-lap race + 5 restarts | `< 64 MB` total, `< 15 MB` growth after GC | Continuous monotonic heap climb | Manual DevTools Memory heap snapshot diff |
| **Canvas** | Backing buffer dimensions | Exactly `1280 x 720` (`VIEW`) | Dynamic unbounded DPR > 4K causing fill-rate stall | `render.js:10-11` (`canvas.width/height`) |
| **Viewport CSS** | Display sizing | `100vw x 100vh`, `overflow: hidden` | Visible scrollbars or clipped canvas | `game/index.html:10-18` |
| **Screenshots** | Per-image JPEG byte size (`screenshots/*.jpg`) | `<= 150,000 B` (`~146 KiB`) | `> 262,144 B` (`256 KiB`) | `main.ts:18-21` (`screenshots.max_bytes`) |
| **Screenshots** | Count & current baseline sizes | `4` files (`79,411 B`–`100,229 B`) | `0` or `> 4` files | `1-race` `83,219 B`, `2-drift` `88,688 B`, `3-finish` `100,229 B`, `4-title` `79,411 B` |
| **Dossier Text** | Source UTF-8 byte budget | `<= 120,000 B` (current `85,915 B`) | `> 163,840 B` (`160 KiB`) | `main.ts:17` (`text_max_bytes`) |
| **Game Tree** | File/dir count & byte cap | `<= 100` entries (current `15`), `< 1 MiB` | `> 993` entries or `> 50,331,648 B` | `main.ts:22-24`, `vendor/makefun-game.ts` |

**Tuning & Profiling Notes for `render.js`**:
- Watch `shadowBlur` calls inside `drawLighthouse` (`shadowBlur = 26`), `drawScenery` (`shadowBlur = 8` x 11 string lights), `drawCar` (`shadowBlur = 9` x 4 cars), and `drawHUD` / `drawCountdown` (`shadowBlur = 18..35`) on software-rendered or low-power GPUs; if p95 frame time approaches `14 ms`, `shadowBlur` in `drawScenery` is the primary low-risk candidate to dial back.
- Track nearest-point lookup (`track.nearest` in `track.js:102-136`) scans `360` segments per car per step (`4` cars + `4` AI checks = `8 * 360 = 2,880` segment checks per `16.67 ms` step = `172,800` checks/sec). Verify CPU time stays `< 1.0 ms/frame` even during 15-step catch-up bursts.

---

## 7. Audio Checks & Mute Behavior
Inspect `game/src/audio.js` (`createAudio`) and `game/src/main.js`:

1. **Silent-by-Default Boot**
   - On page load in `run()`, `audio.muted` starts `true` and `context` stays `null`.
   - Confirm no `AudioContext` warning appears in Chrome/Safari DevTools on load before user interaction, and headless runs do not hang or throw if `AudioContext` is blocked or absent.

2. **First Unmute (`KeyM`) & Synthesis Graph**
   - Press `KeyM` once on the title screen or during a race.
   - Verify `#status` announces `"Sound on."` and `audio.muted === false`.
   - Verify `ensure()` creates one `AudioContext`, one `sawtooth` oscillator (`62 Hz` base, `engineGain = 0.025`), and one looping `0.5 s` mono white-noise `BufferSource` routed through an `1800 Hz` `bandpass` `BiquadFilter` (`skidGain = 0`).
   - Note: Confirm `KeyM` works only on `keydown` with `!event.repeat` (`input.js:34`), not on canvas `pointerdown` (`pointerdown` only emits `ACTION_CONFIRM`).

3. **Speed & Drift Audio Modulation**
   - Accelerate from `0` to `430 u/s` (`292 km/h`): confirm engine pitch rises smoothly (`54 + (speed / 430) * 115` Hz -> `54 Hz` idle up to `169 Hz` at max speed, `~181.8 Hz` on nitro) and gain scales smoothly (`0.018` to `0.046`, `~0.049` on nitro) with `0.08 s` exponential time constant.
   - Trigger a drift (`car.drifting === true`): confirm bandpass tire-skid noise fades in cleanly to gain `0.028` (`0.05 s` time constant) and drops back to `0` immediately when `drifting` becomes `false` or speed drops below `75`.

4. **Mute Toggle & Rapid Toggling**
   - Press `KeyM` again while moving and drifting: confirm `context.suspend()` silences both engine and skid immediately and `#status` updates to `"Muted."`.
   - Press `KeyM` rapidly 10 times: confirm `ensure()` runs only once (no duplicate oscillators or leaked `AudioContext` instances) and final audio state matches `#status`.

5. **Screenshot Mode Isolation**
   - Load `?shot=race&seed=5` and verify `run()` is bypassed (`main.js:108`), so `createAudio()` is never instantiated and pressing `M` does nothing.

---

## 8. Edge Cases & Fault Injection

1. **Tab Hidden (`visibilitychange`) & Window Focus Loss (`blur`)**
   - Hold `KeyW` + `KeyD` while racing, then `Alt+Tab` / click browser address bar (`window` `blur`): confirm `held.clear()` (`input.js:37`) stops throttle and steering immediately so the buggy does not drive endlessly into a wall on focus return.
   - Switch to another browser tab during `racing` (`document.hidden === true`): confirm `visibilitychange` (`main.js:96-102`) transitions `world.race.phase` to `'paused'`, stores `pausedFrom = 'racing'`, and updates `#status` to `"Paused."`. Return after `5 s` and confirm `raceTime` did not jump and `KeyP` resumes cleanly.
   - Repeat tab switch during `countdown`: verify `dt` clamp (`0.25 s`) prevents skipping the entire 3-second countdown in one frame; note whether `countdown` remains unpaused on tab hide (see Section 11).

2. **Key Repeat (`event.repeat`)**
   - Hold `Enter` for `2 s` on `title`: confirm `ACTION_CONFIRM` fires once, starting the race without re-triggering later.
   - Hold `KeyP` for `2 s` during `racing`: confirm pause engages once and does NOT strobe between `paused` and `racing`.
   - Hold `KeyM` for `2 s`: confirm audio toggles exactly once per physical press.
   - Hold `KeyR` for `2 s`: confirm checkpoint reset triggers once without continuous spark spam.
   - Hold `ArrowDown` or `Space`: confirm `event.preventDefault()` still runs on repeated keydown events (`input.js:33`) so the viewport never scrolls.

3. **Touch & Pointer Behavior**
   - Load on a touch viewport or Chrome DevTools Device Toolbar (touch enabled).
   - Tap the canvas on `title` and `finished`: confirm `pointerdown` fires `ACTION_CONFIRM`, focuses `#game`, and `touch-action: none` prevents pinch-zoom/panning.
   - Attempt touch-only driving: document that no virtual touch buttons exist in `index.html`/`input.js` (hardware keyboard is required for steering/throttle/drift/nitro).

4. **Viewport Resize & Aspect Ratios**
   - Test window sizes `1280x720` (16:9 native), `1920x1080` (16:9 scaled), `1024x768` (4:3), `2560x1080` (21:9 ultrawide), and `390x844` (mobile portrait).
   - Verify zero scrollbars appear (`overflow: hidden`), backing buffer stays `1280x720`, and all four HUD corners (`x: 26..336`, `1002..1254`, `y: 22..142`, `526..698`) remain inside the canvas without clipping.
   - Evaluate visual aspect distortion at 4:3 and 21:9 (CSS `100vw x 100vh` stretches the 16:9 buffer non-uniformly).

5. **Stale Cache & Multi-Module Coherence**
   - With `node serve.ts`, verify response header `cache-control: no-store` prevents stale module reuse after editing `config.js` or `hud.js`.
   - Simulate a cached static host by serving with `max-age` and testing a hard reload (`Shift+Reload`) after modifying a constant (e.g., `CAR.maxSpeed`); confirm all 14 files under `game/` refresh coherently without partial stale ES module imports.

6. **Missing Favicon Handling**
   - Inspect DevTools Network tab on a clean load of `http://localhost:8080/`.
   - Confirm `<link rel="icon" href="data:,">` (`game/index.html:7`) suppresses any browser request for `/favicon.ico`, producing zero `404` responses in server logs and DevTools.

---

## 9. Regression List: Check-to-File / Feature Mapping

| Check Area | Verification Focus | Primary File(s) |
| :--- | :--- | :--- |
| Static HTTP serving, MIME types, `no-store`, traversal guard | `403`/`404`/`400`, port flag, headers | `serve.ts` |
| Dossier packaging & screenshot/source byte caps | `text_max_bytes`, `screenshots.max_bytes`, `game_max_files` | `main.ts`, `vendor/makefun-game.ts`, `shots.json` |
| Page shell, favicon suppression, ARIA status, touch CSS | `data:,` icon, `100vw x 100vh`, `touch-action: none`, `#status` | `game/index.html` |
| Fixed-step loop, `0.25s` clamp, pause, reset, visibility, `?shot=` boot | `run()`, `paintShot()`, `visibilitychange`, `togglePause()` | `game/src/main.js` |
| Tuning constants, palette, 15 track control points, lighthouse coords | `VIEW`, `STEP`, `KMH`, `LAPS`, `CAR`, `TRACK`, `CAR_PROFILES` | `game/src/config.js` |
| Key bindings, `preventDefault`, `!event.repeat`, `blur` clear, `pointerdown` | `createInput`, `GAME_KEYS`, `takeActions()`, `controls()` | `game/src/input.js` |
| Car physics, drift boost, nitro, wall bounce, car collisions, particle/mark caps | `stepCar`, `collideCars`, `resetCarToCheckpoint`, `updateParticles` | `game/src/car.js` |
| Grid placement, countdown, 8 checkpoints, lap transitions, positions, confetti | `beginRace`, `updateRace`, `checkCheckpoints`, `finishRace`, `stageResults` | `game/src/race.js` |
| Rival pacing, traffic lane-shift, pressure wobble, AI corner braking/nitro | `createAI`, `driveAI` | `game/src/ai.js` |
| Closed Catmull-Rom ribbon, arc-length lookup, nearest-point projection | `createTrack`, `at`, `pointAt`, `nearest`, `minimapPath` | `game/src/track.js` |
| Speed-based look-ahead, zoom pull-back, yaw lag, shake decay | `updateCamera`, `placeCamera` | `game/src/camera.js` |
| HUD panels, speedometer, nitro/drift bars, minimap, title, pause, results | `drawHUD`, `drawTitle`, `drawResults`, `drawCountdown`, `drawPaused` | `game/src/hud.js` |
| Sky, sea, dunes, curbs, barriers, gantry, lighthouse beam, cars, speed lines | `createRenderer`, `draw`, `drawCars`, `drawLighthouseBeam` | `game/src/render.js` |
| Headless-safe WebAudio, sawtooth engine pitch/gain, bandpass drift skid | `createAudio`, `toggle()`, `update(world)` | `game/src/audio.js` |
| Deterministic Mulberry32 PRNG for shots, dust, sparks, confetti, AI | `createRng` | `game/src/rng.js` |
| Posed states for `race`, `drift`, `finish`, `title` at `seed=5` | `stageShot`, `stageRace`, `stageDrift`, `stageFinish`, `stageTitle` | `game/src/shots.js` |

---

## 10. Release Sign-Off Criteria
A candidate build of SALTWIND may be tagged for release only when every gate below passes:

1. **Zero Runtime Errors**: Clean fresh-clone launch via `node serve.ts` produces `0` console errors, `0` uncaught exceptions, and `0` HTTP `4xx`/`5xx` requests across Chromium, Firefox, and Safari.
2. **Deterministic Shot Parity**: All 4 `?shot=<name>&seed=5` routes (`race`, `drift`, `finish`, `title`) set `window.__shotReady = true` within 2 animation frames and match Section 5 visual/numeric assertions.
3. **Full Race Completion**: At least one complete 3-lap race (`title -> countdown -> racing -> pause/resume -> drift boost -> nitro -> reset -> finish -> restart`) passes every row `R-01` through `R-16` with accurate lap times, checkpoint order, and restart state reset.
4. **Budget Compliance**:
   - Steady-state CPU frame time `<= 12.0 ms` p95 (`< 16.67 ms` hard ceiling) at `1280x720`.
   - Heap growth `< 15 MB` across a 3-lap race + 5 restarts; particle (`<= 400`), mark (`<= 700`), and confetti (`<= 150`) caps verified.
   - All 4 files in `screenshots/` are valid JPEG/PNG images `<= 262,144` bytes each, and `node main.ts` succeeds with exit code `0`.
5. **Audio & Edge-Case Hygiene**: Game boots muted (`muted === true`), `KeyM` toggles cleanly without oscillator leaks, `blur` prevents stuck inputs, `visibilitychange` pauses active racing, and `event.repeat` does not double-trigger actions.

---

## 11. Risks, Observed Discrepancies & Unknowns

- **Paused Reset Hint vs. Runtime Guard (Confirmed Code Discrepancy)**: `drawPaused` (`game/src/hud.js:298`) displays `"P to resume  ·  R to reset to the last checkpoint  ·  M to mute"`, whereas `handleActions` (`game/src/main.js:74`) only executes `ACTION_RESET` when `world.race.phase === 'racing'`. Pressing `R` while paused silently does nothing; QA should flag this UX mismatch for either updating the pause copy or allowing reset from pause.
- **Unmuted Audio Continues During Pause (Confirmed Code Behavior)**: `audio.update(world)` (`game/src/main.js:92`) runs on every `frame()` even when `world.race.phase === 'paused'`. If unmuted before pausing, engine oscillator tone (and skid noise if paused mid-drift) persists until unpaused or muted with `KeyM`.
- **Staged Finish Row Math (`?shot=finish&seed=5`)**: In `stageFinish` (`game/src/shots.js:215,242`) and `stageResults` (`game/src/race.js:250-255`), the left summary panel prints `player.totalTime` (`1:42.35`), while the `CLASSIFICATION` table adds `i * 1.37` starting from `102.35` (`1 MIRAGE 1:42.35`, `2 SALTWIND 1:43.72`), creating a `1.37 s` discrepancy between the two `SALTWIND` times in the staged screenshot.
- **Non-16:9 Viewport Stretching**: `canvas` backing resolution is fixed at `1280x720` (`game/src/render.js:10-11`) while CSS forces `width: 100vw; height: 100vh` (`game/index.html:14-15`). Ultrawide or portrait windows stretch circular gauges and car proportions unless letterboxed.
- **Touch-Only Playability Gap**: `pointerdown` confirms `title`/`finished`, but no virtual touch controls exist for steering, throttle, brake, handbrake, or nitro; mobile/tablet play without a keyboard is unsupported.
- **Tab-Hide During Countdown**: `visibilitychange` (`game/src/main.js:96-102`) auto-pauses when `phase === 'racing'`, not `phase === 'countdown'`. Switching tabs mid-countdown stalls via `requestAnimationFrame` throttling and `0.25 s` clamp rather than showing the `PAUSED` overlay.
- **Hardware & Browser Coverage Unknowns**: Real-device `shadowBlur` fill-rate performance on integrated/low-power GPUs and Safari WebAudio unlock behavior on strict autoplay policies remain unverified until executed on target hardware.
