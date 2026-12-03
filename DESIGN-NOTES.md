# SALTWIND — Technical Design Notes

## 1. System Overview and Design Pillars

SALTWIND is a self-contained, top-down coastal night racer built as a zero-dependency browser application using native ES modules and the HTML5 Canvas 2D API. All gameplay logic, track geometry, procedural visuals, HUD layout, and synthesized sound live under `game/`, served locally without a bundler via `serve.ts` and packaged for distribution through `main.ts` and `vendor/makefun-game.ts`.

### Core Design Pillars

- **Momentum over simulation tedium:** Driving physics prioritize immediate readability and satisfying drift-to-boost flow rather than multi-tire telemetry. A two-axis forward/lateral velocity split gives predictable grip on straights, controlled tail-out rotation under handbrake, and a punchy exit boost when straightening out.
- **Twilight figure-ground clarity:** A coastal night palette pairs deep indigo-violet skies and dark slate asphalt with warm sand, cream-and-coral curbs, and saturated buggy liveries so vehicles, corners, and particles remain legible at 300 km/h.
- **Zero-asset procedural craft:** Every visual element—sky gradients, twinkling stars, desert dunes, animated shoreline waves, palm trees, overhead gantry, lighthouse sweep, buggies, particles, and HUD panels—is drawn procedurally onto a single `1280x720` canvas. Every sound is synthesized on demand with WebAudio.
- **Deterministic visual verification:** A seeded Mulberry32 PRNG (`game/src/rng.js`) and URL-driven scene staging (`?shot=` and `?seed=` via `game/src/shots.js`) allow any key game moment to be reproduced pixel-for-pixel across runs.
- **Pure simulation boundary:** State mutation and math live in `track.js`, `car.js`, `ai.js`, `camera.js`, and `race.js` with zero DOM or Canvas references, keeping `render.js` and `hud.js` purely observational consumers of the `world` object.

### The Night-Run Fantasy

The game stages a three-lap twilight sprint across wind-scoured coastal salt flats beside a northern sea. Four salt-stained dune buggies—the player's cyan `SALTWIND` (#7), crimson `MIRAGE` (#3), amber `DUNE` (#9), and violet `TIDE` (#4)—launch from a staggered grid under a glowing start gantry. Ahead lies a fast coastal straight, a tightening dune hairpin, and a rhythmic sea-side chicane swept by an amber lighthouse beam anchored northeast of the circuit at `(1000, -700)`.

### Module Architecture

- **`game/index.html`**: Minimal host document defining the dark `#080a1c` viewport backdrop, the full-viewport `#game` canvas with `tabindex="0"` and descriptive `aria-label`, and a visually hidden `#status` live region for assistive announcements.
- **`game/src/config.js`**: Single source of truth for viewport dimensions (`VIEW`), timestep (`STEP`), speed scaling (`KMH`), lap count (`LAPS`), track dimensions (`TRACK`), vehicle tuning (`CAR`), racer identities (`CAR_PROFILES`), typography (`FONT`, `MONO`), color tokens (`PALETTE`), spline `CONTROL_POINTS`, and `LIGHTHOUSE` geometry.
- **`game/src/rng.js`**: Deterministic Mulberry32 PRNG factory (`createRng`).
- **`game/src/track.js`**: Closed Catmull-Rom circuit builder (`createTrack`), arc-length lookup tables, signed lateral offset projection, and minimap path decimation.
- **`game/src/car.js`**: Vehicle factory, grid/pose placement, checkpoint reset, longitudinal/lateral dynamics, drift charging, nitro, barrier collisions, car-to-car impulses, and particle/skid lifecycle.
- **`game/src/ai.js`**: Rival steering, corner braking, traffic overtaking, pressure mistakes, and straight-line nitro logic (`createAI`, `driveAI`).
- **`game/src/camera.js`**: Speed-reactive chase camera with heading alignment, zoom easing, and screen shake (`createCamera`, `updateCamera`, `placeCamera`).
- **`game/src/race.js`**: World initialization (`createWorld`), grid setup (`resetGrid`), race start (`beginRace`), fixed-step state machine (`updateRace`), checkpoint validation (`checkCheckpoints`), ranking (`updatePositions`), and podium/confetti generation (`finishRace`, `stageResults`, `spawnConfetti`).
- **`game/src/render.js`**: Complete Canvas 2D world renderer (`createRenderer`) compositing sky, terrain, sea, track, lighthouse, scenery, skid marks, trails, particles, cars, speed lines, and confetti.
- **`game/src/hud.js`**: HUD telemetry panels, minimap, arc speedometer, countdown, pause screen, title screen, and finish classification (`drawHUD`, `drawTitle`, `drawResults`, `drawCountdown`, `drawPaused`).
- **`game/src/input.js`**: Keyboard state set, one-shot action bitmask, pointer confirmation, and focus/blur hygiene (`createInput`).
- **`game/src/audio.js`**: Mute-first procedural WebAudio engine and tire-skid synthesizer (`createAudio`).
- **`game/src/shots.js`**: Deterministic pose stager for `race`, `drift`, `finish`, and `title` captures (`stageShot`).
- **`game/src/main.js`**: Boot sequence, `?shot=` branch, fixed-timestep `requestAnimationFrame` loop, visibility auto-pause, and action routing.

---

## 2. Track Builder, Spline Sampling, Checkpoints, and Lap Validation

### Circuit Layout and Control Points

The circuit is defined in `game/src/config.js` by 15 hand-authored 2D `CONTROL_POINTS` forming a closed counterclockwise/clockwise loop around a coastal basin roughly spanning `x` from `-830` to `850` and `y` from `-560` to `235` in world units (where 1 world unit equals roughly 1 pixel at camera zoom `1.0`). Key landmarks along the loop include:

- **Coastal Start Straight (`[-560, 220]` through `[280, 210]`):** A broad southern straightaway carrying the start/finish line, overhead gantry, string lights, and staggered four-car grid.
- **Eastern Sweeper and Dune Hairpin (`[620, 150]` -> `[815, -40]` -> `[850, -300]` -> `[670, -520]`):** A rising right-to-left bend along the eastern dunes that tightens near the lighthouse headland before turning westward along the coast.
- **Sea-Side Chicane (`[390, -560]` -> `[150, -470]` -> `[-30, -300]` -> `[-190, -330]` -> `[-340, -500]`):** An S-bend dipping inland away from the northern shoreline before rejoining the coastal straight.
- **Western Return (`[-600, -520]` -> `[-790, -390]` -> `[-830, -120]`):** A fast sweeping corner returning onto the start straight.

`TRACK` fixes the ribbon's physical and sampling geometry: `halfWidth: 76` (total asphalt width `152` units), `curb: 9`, `barrierGap: 18`, `samplesPerSegment: 24`, and `checkpoints: 8`.

### Closed Catmull-Rom Spline Sampling

In `game/src/track.js`, `createTrack()` evaluates a standard centripetal-style uniform Catmull-Rom cubic polynomial (`curve(p0, p1, p2, p3, t)` with `0.5` scaling) across all 15 control-point spans, wrapping indices modulo `CONTROL_POINTS.length`. With `24` samples per segment, the raw polyline contains `360` unique stations plus a closing duplicate of sample `0` (`361` entries total in `points`).

For each sample vertex, `createTrack()` precomputes five geometric attributes:

1. **World Position `(x, y)`:** Direct spline evaluation.
2. **Cumulative Arc Length `s`:** Sum of Euclidean chord lengths between consecutive samples, establishing `fullLength` at the final vertex.
3. **Unit Tangent `(tx, ty)`:** Normalized central difference between vertex `(i - 1)` and vertex `(i + 1)` wrapped across `raw.length - 1`, avoiding sharp tangent jumps at sample boundaries.
4. **Unit Lateral Normal `(nx, ny)`:** Orthogonal left/right frame `(-ty, tx)` derived directly from the normalized tangent.
5. **Signed Curvature `curvature`:** Computed in a second pass by taking the wrapped signed angular deltas `before` and `after` between adjacent tangents (`atan2(sin(v), cos(v))`) and dividing their sum by the local arc-length span `max(1, prevSpan + nextSpan)`. Positive vs. negative signs encode turn direction for AI apex selection and braking estimation.

### Arc-Length Queries and Spatial Projection

Because uniform parameter `t` in Catmull-Rom splines does not move at constant world speed, all gameplay systems query the track through arc-length `s` rather than segment index:

- **`wrap(s)`:** Wraps any distance cleanly into `[0, fullLength)` via `((s % fullLength) + fullLength) % fullLength`, supporting negative offsets such as `L - 265` for title camera placement.
- **`at(s)`:** Wraps `s`, performs a binary search over the monotonic `points[i].s` array to bracket the containing chord `[a, b]`, linearly interpolates `x`, `y`, `tx`, `ty`, and `curvature` by normalized chord progress `t`, and re-normalizes `(tx, ty)` and `(nx, ny)` so interpolated vectors remain unit-length.
- **`pointAt(s, offset = 0)`:** Evaluates `at(s)` and displaces the centerline point along its normal by `offset`, returning `{ x, y, q }`. Used for grid slots, curbs, barriers, scenery placement, and AI pursuit targets.
- **`nearest(x, y)`:** Projects an arbitrary 2D point `(x, y)` onto every chord `points[i] -> points[i + 1]` in the 360-segment ribbon, clamping projection parameter `t` to `[0, 1]`. For the minimum squared-distance segment, it computes arc length `s = a.s + segLen * t`, local tangent/normal from the chord vector, Euclidean `distance`, signed lateral `offset = (x - px) * -ty + (y - py) * tx`, and interpolated `curvature`.
- **`forwardDistance(from, to)`:** Returns `wrap(to - from)`, giving the forward arc distance along the loop from one station to another without wrap-around discontinuities.
- **`minimapPath(step = 7)`:** Decimates `points` by taking every `step`-th vertex (`hud.js` passes `step = 6`, yielding ~61 vertices) for crisp minimap rendering.

### Checkpoints and Lap Validation

Eight evenly spaced checkpoints are generated at `s = (i * fullLength) / 8` for `i = 0..7` (`checkpointS(index)` wraps modulo `8`). Index `0` coincides with the start/finish line at `s = 0`.

At race start (`resetGrid` in `game/src/race.js`), each car initializes `lap = 1`, `nextCheckpoint = 1`, `lastCheckpointS = 0`, `lapStartTime = 0`, and `progress = 0`. Grid positions place `MIRAGE` at `(178, -24)`, `DUNE` at `(178, +24)`, `TIDE` at `(142, 0)`, and the player `SALTWIND` at `(98, 0)`—putting the player fourth on the grid behind the three rivals, all ahead of `s = 0` so they do not immediately trigger checkpoint `0` on launch.

Each physics tick during the `racing` phase, `checkCheckpoints(world, car)` enforces ordered gate traversal:

1. **Corridor and speed gate:** Checks `near.distance <= 18`, `Math.abs(near.offset) <= track.halfWidth - 8` (`68`), and `car.speed >= 8`.
2. **Longitudinal proximity gate:** Computes the shorter wrapped arc distance `gap` between `near.s` and `targetS = track.checkpointS(car.nextCheckpoint % 8)` and requires `gap <= 20`. At peak nitro speed (`478` units/s, or `~7.97` units per `1/60s` step), a 40-unit longitudinal capture window guarantees multiple ticks inside the gate.
3. **Checkpoint vs. Lap Transition:** If `car.nextCheckpoint < 8`, `nextCheckpoint` increments, `lastCheckpointS` updates to `targetS` (saving the respawn anchor for `R`), and `progress` updates. Once all intermediate gates `1..7` have been cleared (`nextCheckpoint === 8`), `targetIndex` wraps to `0` (start/finish). Crossing `s = 0` records `lapTime = race.raceTime - car.lapStartTime`, updates `lastLapTime` and `bestLapTime`, resets `lapStartTime` and `lastCheckpointS = 0`, triggers a `0.35` screen flash for the player, and either increments `car.lap` (displaying `LAP 2 / 3` or `FINAL LAP` for `1.4s`) or marks `car.finished = true` when `car.lap >= LAPS` (`3`).

### Position Ranking and Finish Trigger

Every racing tick after `collideCars` and `checkCheckpoints`, `updatePositions(world)` sorts a shallow copy of `world.cars`: finished cars rank before active cars, finished cars sort ascending by `finishTime`, and active cars sort descending by `car.progress = (car.lap - 1) * track.length + near.s`. When `world.player.finished` becomes `true`, `finishRace(world)` transitions `world.race.phase` and `world.scene` to `'finished'`, freezes the final `world.race.results` table (falling back to `world.race.raceTime` for rivals still on track), and spawns 150 celebratory confetti pieces.

---

## 3. Car Model, Tyre Grip, Drift, Nitro, and Collision Response

### Vehicle State and Coordinate Frame

Each buggy created by `createCar` (`game/src/car.js`) has a physical footprint of `length: 46`, `width: 23`, and collision `radius: 17`. Vehicle kinematics operate in world space `(x, y, vx, vy, angle)` while decomposing velocity every tick into the car's body-local basis:

- Forward unit vector: `(fx, fy) = (cos(angle), sin(angle))`
- Rightward unit vector: `(rx, ry) = (-fy, fx)`
- Longitudinal speed: `vLong = vx * fx + vy * fy`
- Lateral slip speed: `vLat = vx * rx + vy * ry`

This split allows independent tuning of engine thrust, braking, aerodynamic drag, and sideways tyre grip without simulating four separate wheel contact patches.

### Steering and Longitudinal Dynamics

- **Speed-sensitive steering authority:** `steerAuthority = Math.min(1, Math.abs(vLong) / 90)` prevents the car from rotating in place when stationary and ramps smoothly to full authority by `90` world units/s. When `vLong < -2`, steering direction flips (`reverse = -1`) so reversing behaves naturally. Holding `Space` (handbrake) multiplies base `CAR.steerRate` (`2.7 rad/s`) by `CAR.driftSteer` (`1.65`), allowing rapid nose rotation (`4.455 rad/s`) into corners.
- **Throttle, braking, reverse, and coasting:**
  - Simultaneous throttle and brake prioritizes deceleration, subtracting `CAR.brake * dt` (`540 * dt`) along the current sign of `vLong`.
  - Pure throttle adds `CAR.accel * dt` (`318 * dt`).
  - Pure brake decelerates at `540 * dt` while `vLong > 4`, then transitions smoothly into reverse acceleration at `CAR.reverseAccel` (`170 * dt`), capped at `-CAR.reverseSpeed` (`-105`).
  - With neither pedal pressed, rolling resistance subtracts `CAR.rolling * dt` (`20 * dt`) and snaps small residual velocities to zero.
- **Drag and top speed:** Exponential longitudinal damping `Math.exp(-CAR.drag * dt)` (`drag: 0.72`) bounds cruising equilibrium, followed by clamping `vLong` to `[-105, CAR.maxSpeed + (boosting ? 48 : 0)]` (`430` normal, `478` under nitro). Multiplied by `KMH = 0.68`, displayed top speeds reach `~292 km/h` naturally and `~325 km/h` on nitro.

### Tyre Grip, Handbrake Drift, and Drift Boost

Lateral velocity `vLat` decays exponentially each tick via `vLat *= Math.exp(-grip * dt)`:

- **Normal cornering (`grip = 8.5`):** Lateral slip dissipates rapidly (time constant `~0.118s`), keeping the buggy planted and responsive along its nose vector.
- **Handbrake drift (`driftGrip = 1.55`):** Holding `Space` drops lateral damping by more than 5x (time constant `~0.645s`), letting inertia carry the chassis sideways while `driftSteer` (`1.65x`) swings the nose toward the apex.

A car enters the active `drifting` state when `car.speed > 75 && Math.abs(vLat) > 18 && controls.handbrake`. While drifting:

- `driftCharge` accumulates at `0.62/s` up to `1.0` (~1.61s for a full charge).
- Every `0.035s` (`dustTimer`), `emitDust` spawns two dust puffs behind `rearAxle(car)` (`13` units aft of center) biased away from the slip direction, alongside 1 amber spark (`#ffc66b`).
- Every drift tick appends a dark skid-mark segment behind the rear axle with width `4 + min(3, slip / 34)` and initial alpha `0.42`. When `world.marks.length` exceeds `700`, the oldest `80` segments are spliced out in one batch.

When the player releases the handbrake (or speed/slip drops below threshold) with `driftCharge > 0.18`, the accumulated energy fires as a **Drift Boost**:

- `vLong` receives an immediate impulse of `CAR.driftBoost * driftCharge` (up to `+150` world units/s). Because this executes *after* the tick's `vLong` clamp, the buggy can briefly surge past `maxSpeed` on corner exit before longitudinal drag pulls it back down.
- `car.nitro` recovers up to `+6` units (`6 * driftCharge`), `12` cyan sparks (`#6fe7dd`) burst from the chassis, and `driftCharge` resets to `0`.

### Nitro System

Holding `Shift` activates nitro whenever `car.nitro > 0.4` and `vLong > 8`. Nitro adds `CAR.nitroAccel * dt` (`470 * dt`)—more than doubling standard acceleration—while draining `CAR.nitroDrain * dt` (`31/s`, yielding roughly `3.2` seconds from a full `100`-unit tank) and lifting the speed cap by `+48` units/s. Whenever `controls.nitro` is false, the tank regenerates passively at `CAR.nitroRegen` (`2.4/s`), ensuring players are never permanently starved of boost over a three-lap race.

### Wall Friction, Barrier Bounce, and Car-to-Car Collisions

After integrating `(x, y)` and recomputing `track.nearest(car.x, car.y)`:

- **Shoulder scrub (`|near.offset| > track.halfWidth - 2`, i.e. `> 74`):** Running onto the curb/sand edge applies extra velocity damping `Math.exp(-1.1 * dt)` and emits brown sand-dust particles (`#c49b7b`) every `0.06s`.
- **Barrier collision (`|near.offset| > track.halfWidth + 9`, i.e. `> 85`):** Position is projected back onto the `±85` wall boundary along `near.nx, near.ny`. Normal velocity is reflected using `1 + CAR.wallBounce` (`1.34`), and total `(vx, vy)` is scaled by `0.8` to bleed cornering momentum on hard scrapes. `world.shake` spikes to `min(0.9, 0.18 + car.speed / 900)`, and `10` orange sparks (`#ffbd6a`) spawn when `car.speed > 100`.
- **Car-to-car contact (`collideCars`):** Performs pairwise circle-circle checks across all 4 cars with combined diameter `CAR.radius * 2 = 34`. Overlapping cars separate symmetrically (`push = (34 - dist) * 0.5`). If closing relative normal velocity `relative < 0`, an equal-mass impulse of `-relative * 0.55` transfers momentum along the collision normal (corresponding to a low restitution bounce of `0.1` so bumps jostle without launching cars sideways), sets `world.shake >= 0.22`, and spawns `5` sparks at the contact midpoint.
- **Checkpoint recovery (`resetCarToCheckpoint`):** Pressing `R` during `racing` teleports the player back to `(car.lastCheckpointS, 0)` aligned with the centerline tangent, zeros velocity and drift charge, adds `0.35` shake, and emits `9` amber sparks.

---

## 4. AI Driver: Racing Line, Avoidance, and Difficulty

### Rival Roster and Personality Tuning

The three AI opponents (`MIRAGE`, `DUNE`, `TIDE`) share the identical `stepCar` physics integrator as the player—there is no rubber-banding, speed cheating, or artificial teleportation. Instead, differentiation comes from three scalar personality parameters initialized in `createWorld` (`game/src/race.js`) and consumed in `driveAI` (`game/src/ai.js`):

| Buggy | Color | Grid | `lane` | `nerve` | `boostBias` | Driving Character |
| --- | --- | --- | --- | --- | --- | --- |
| `MIRAGE` | `#ff6f7d` | 1 | `-8` | `0.72` | `0.70` | Pole-sitter; holds a tight inside-left bias, uses nitro frequently on straights, rarely makes mistakes. |
| `DUNE` | `#ffc857` | 2 | `+9` | `0.52` | `0.45` | Conservative middle-pack runner; rides wider outside lines, conserves nitro, most prone to pressure wobbles. |
| `TIDE` | `#b28dff` | 3 | `+2` | `0.86` | `0.90` | Aggressive chaser; highest nerve, heaviest nitro usage, and the only rival brave enough to trigger handbrake drifts in tight bends. |

### Lookahead Pure-Pursuit and Corner Braking

Each tick, `driveAI` locates the car on the spline via `track.nearest(car.x, car.y)` and casts a speed-proportional lookahead distance `look = 110 + speed * 0.55` (ranging from `110` at launch to `~346` at top speed). It queries two stations ahead:

- `ahead = track.at(near.s + look)` for steering target coordinates and exit straightness.
- `bend = track.at(near.s + look * 0.72)` for braking anticipation and apex placement.

The target lateral offset `lane` blends a curvature-driven apex shift (`Math.sign(bend.curvature) * track.halfWidth * 0.22`, roughly `±16.7` units) with the rival's static `car.ai.lane` preference, before clamping to `±(track.halfWidth - 26)` (`±50` units) to keep a 26-unit safety margin from walls.

Corner speed targeting scales inversely with upcoming curvature: `targetSpeed = CAR.maxSpeed * (1 - Math.min(0.6, Math.abs(bend.curvature) * 150))`, clamping slowest hairpin targets to `40%` of `maxSpeed` (`172` units/s). Additionally, whenever `inCorner` (`|bend.curvature| > 0.012`) coincides with `speed > 260`, `driveAI` forces full braking (`brake = 1`) to scrub entry speed before the apex.

### Traffic Avoidance and Overtaking

To prevent single-file trains or rear-end pileups, each rival scans all other cars for the closest vehicle ahead within `forwardDistance` `(2, 190)`:

- When a lead car is within `175` units, the follower checks lateral offsets (`(car.lat ?? near.offset) < (traffic.lat ?? 0)`) and shifts its target `lane` by `±26` units toward the roomier side of the track.
- Simultaneously, it raises `targetSpeed` to at least `min(CAR.maxSpeed, traffic.speed + 6)` so overtaking maneuvers do not stall mid-pass on gentle curves.

### Pressure Mistakes and Wobble

Racing closely triggers human-like fallibility. When `trafficGap < 130` and no mistake is active, a rival rolls `world.rng.chance(0.008 * (1.2 - car.ai.nerve))` each tick—making low-nerve `DUNE` (`0.52`) roughly twice as error-prone as `TIDE` (`0.86`). A triggered mistake sets `mistake` between `0.35s` and `0.90s`, adding a sinusoidal lane oscillation (`±18` units at `17 rad/s`) and cutting `targetSpeed` by `6%` (`* 0.94`). Outside active mistakes, `wobble` decays smoothly by `0.9` per tick. Note that `car.ai.mistake` is currently decremented by `dt` twice inside `driveAI`, which doubles the effective mistake recovery speed (`0.175s` to `0.45s` real duration).

### Pedal, Handbrake, and Nitro Control

- **Throttle / Brake:** Full throttle (`1`) below `targetSpeed - 4`, full brake (`1`) above `targetSpeed + 12`, and `0.35` feathering inside the `[targetSpeed - 4, targetSpeed + 12]` deadband to avoid jerky on/off oscillation.
- **Handbrake Drift:** Engaged only when `inCorner && speed > 300 && |bend.curvature| > 0.03 && nerve > 0.75`. Among the default roster, only `TIDE` (`0.86`) satisfies the nerve threshold, giving it visible late-braking slides in sharp corners.
- **Nitro:** Activated only when both `bend` (`|curvature| < 0.007`) and `ahead` (`|curvature| < 0.012`) confirm a clear straight, `car.nitro > 22`, `speed > 150`, and `boostBias > 0.35`—preventing rivals from boosting blindly into barriers.

### Difficulty Calibration

Because AI rivals obey the same acceleration, drag, and grip physics as the player, difficulty emerges from line efficiency and mistake frequency rather than hidden speed multipliers. On clean laps without nitro chaining, `MIRAGE` and `TIDE` run brisk, consistent laps; a player who uses handbrake drifts for `+150` exit boosts and saves nitro for the coastal straight and western sweeper can reliably overtake from P4 into P1 within three laps.

---

## 5. Chase Camera and HUD Composition

### Chase Camera Model

`game/src/camera.js` implements a rotating, heading-up chase camera centered ahead of `world.player`:

- **Dynamic Lookahead:** `look = 92 + speedT * 118` (`speedT = min(1, speed / 430)`), shifting the focal point `92` to `210` units in front of the player's nose so faster speeds reveal further down the upcoming corner.
- **Exponential Damping:** Camera position chases `(player.x + cos(angle) * look, player.y + sin(angle) * look)` with `1 - exp(-5.5 * dt)`, creating subtle acceleration lag and braking compression.
- **Heading-Up Rotation with Drift Lead:** `cam.angle` interpolates via shortest-arc `lerpAngle` (`1 - exp(-5 * dt)`) toward `player.angle + clamp(vLat / 1100, -0.07, 0.07)`. That `±0.07` radian (`±4°`) slip bias subtly tilts the horizon into drifts without disorienting steering inputs.
- **Speed Zoom:** `targetZoom = 0.94 - speedT * 0.16` pulls back from `0.94` at standstill to `0.78` at top speed (eased at `3/s`), widening peripheral visibility in fast sweepers.
- **Screen Shake:** Driven by `max(cam.shake, world.shake)` with decay rates `1.8/s` (`cam.shake`) and `2.2/s` (`world.shake`), sampled in `render.js` as high-frequency orthogonal sinusoids (`sin(time * 57) * shake * 13` and `cos(time * 71) * shake * 9`).

In `render.js`, the world transform translates `(VIEW.width / 2 + shakeX, VIEW.height / 2 + shakeY)`, rotates by `-cam.angle - Math.PI / 2` (aligning the buggy's forward axis straight upward on screen), scales by `cam.zoom`, and translates by `(-cam.x, -cam.y)`.

### HUD Composition (`1280x720` Virtual Grid)

All HUD elements in `game/src/hud.js` share a unified visual grammar built around `panel(ctx, x, y, w, h, accent)`: an `8px` rounded rectangle filled with `rgba(13, 12, 28, 0.78)`, bordered by `1px` `rgba(255, 225, 180, 0.18)`, and anchored on the left edge by a `4px` vertical color bar. Typography pairs `FONT` (`"Trebuchet MS", "Avenir Next", system-ui, sans-serif`) for headings with `MONO` (`"SFMono-Regular", "Cascadia Mono", "Roboto Mono", monospace`) for tabular numerals, using manual `spacedText` letter-spacing on uppercase labels.

During active gameplay (`racing`, `countdown`, `paused`), four corner panels leave the central `60%+` of the viewport unobstructed around the player's car:

1. **Top-Left Race Board (`26, 22`, `310x120`, cyan accent):** Displays `SALTWIND / NIGHT RUN`, large `LAP X/3` and `POSITION X/4` counters (position turns `PALETTE.gold` when P1) separated by a vertical hairline, and bottom `LAP` / `BEST` split timers formatted via `fmtTime` (`M:SS.hh` or `--:--.--`).
2. **Top-Right Field Board (`1002, 22`, `252x120`, neon accent):** Lists `THE FIELD` sorted by live `place`, highlighting the player row in translucent cyan (`rgba(111,231,221,0.12)`), showing each car's 4px color swatch, rank, name, and live speed in `km/h` (or `FIN` once finished).
3. **Bottom-Left Minimap (`26, 548`, `232x150`, amber accent):** Renders `COASTAL CIRCUIT` from `world.track.minimapPath(6)`, uniformly scaled and centered inside an `18px` padded box. Draws a translucent `11px` road halo, `3px` centerline, `curbCream` start tick at `s = 0`, `3px` rival dots, and a `4.4px` player dot ringed by a `4px` cyan halo.
4. **Bottom-Right Speedometer & Boost Cluster (`956, 526`, `298x172`, coral accent):** Features a `260°` arc gauge (`0.78π` to `2.22π`, radius `68`) scaled to `300 KM/H` with a cyan -> amber -> coral linear gradient, 10 radial tick marks that illuminate as speed passes them, and a `43px` monospace `KM/H` readout. Beneath the dial sits the `NITRO` pill bar (cyan while `boosting`, amber while charging/idle), a right-aligned status tag (`DRIFT BOOST READY` above `0.18` charge, otherwise `SHIFT / NITRO`), and a `3px` cyan `driftCharge` progress strip below the nitro bar.

### Modal States and Overlays

- **Title Screen (`drawTitle`):** Dims the live parked grid behind a vertical gradient veil, presents the `SALTWIND` cyan-white-neon gradient wordmark with cyan bloom (`shadowBlur = 36`), `THE NIGHT RUN` subtitle, tagline, a 3x2 control reference grid (`W/UP`, `S/DOWN`, `A D/← →`, `SPACE`, `SHIFT`, `R/P/M`), a pulsing `PRESS ENTER TO RACE` prompt (`0.62 + 0.38 * sin(time * 3.2)`), a driving tip, and a footer rule.
- **Countdown (`drawCountdown`):** Shows `3`, `2`, `1` in `112px` text with amber glow and `HOLD THE LINE` sub-caption, then `GO` in `96px` cyan for the first `0.85s` of racing.
- **Transient Race Banners:** Centered at `(640, 178)` with cyan glow and fade-out (`min(1, messageTime * 2)`) for `LAP 2 / 3`, `FINAL LAP`, and `BACK ON THE LINE`.
- **Pause (`drawPaused`):** Applies a `rgba(8,8,20,0.62)` full-screen scrim with `PAUSED` and keybind reminders (`P`, `R`, `M`).
- **Finish Classification (`drawResults`):** Centers an `828x404` card at `(226, 54)` accented in `gold`, `silver`, or `bronze` according to `world.race.position`, showing `RACE COMPLETE`, a `104px` `P{place}` badge, `TOTAL TIME` and `BEST LAP`, a 4-row `CLASSIFICATION` table highlighting the player, and a pulsing `PRESS ENTER TO RACE AGAIN` prompt, all layered beneath falling confetti.

---

## 6. Procedural Art, Palette, Lighting, Lighthouse Beam, and Particles

### Color Palette and Atmosphere

`PALETTE` in `game/src/config.js` avoids muddy pure-black shadows by anchoring the night scene in warm plum-charcoals and deep coastal indigos:

- **Sky & Horizon:** `#080a1c` (`skyTop`), `#352343` (`skyMid`), `#5a304d`, and `#27192e`, warmed on the eastern horizon by `#ff9d6b` (`skyGlow`) and `#ffd49a` (`sun`).
- **Coastal Terrain & Sea:** Deep ocean `#091c2e` (`seaDeep`) grading to `#102d3c` (`sea`) with `#6ec6c7` (`seaShine`) highlights; salt-flat sand `#7b513f`, `#4b3040` (`dune`), `#875a4d` (`duneLit`), and `#b9a49a` (`salt`).
- **Asphalt & Markings:** `#282633` asphalt over `rgba(7, 7, 16, 0.55)` drop shadow, `#f7dba0` dashed center line, `#f5d9a8` (`curbCream`) and `#c8484e` (`curbRed`) curbs, and `#191722`/`#4e4860` barriers trimmed with `#ffc857` (inside) and `#ff6f7d` (outside) neon edge lines.

### World Rendering Stack

`createRenderer(canvas).draw(world)` executes a strict back-to-front painter's order:

1. **Screen-Space Sky (`drawSky`):** Draws the vertical dusk gradient, an off-center radial sun glow centered at `(1040, 190)` (radius `520`), 90 deterministic stars modulated by slow phase-shifted twinkling (`sin(time * 0.8 + x)`), and a two-ring setting sun disc at `(1042, 196)`. Because sky is drawn before the camera transform, the dusk gradient stays anchored to the screen horizon.
2. **Terrain & Dunes (`drawTerrain`):** Covers `[-1800, -1200]` to `[1800, 1300]` in translucent warm plum (`rgba(74, 45, 53, 0.52)`), stamps 9 rotated elliptical dunes with offset radial gradients to fake low-angle sunset rim lighting, and scatters 26 deterministic salt-crust speckles.
3. **Northern Sea (`drawSea`):** Defines a clipped polygon across `y = -1500` down to a three-segment cubic Bézier coastline around `y ≈ -610`, fills with a deep-to-shallow vertical gradient, composites 24 `screen`-blended animated sine-wave ribbons (`sin(x * 0.012 + time * 0.9 + i) * 5`) inside the clip region, and outlines the shore with a `3px` sand-foam stroke.
4. **Circuit Ribbon & Start Line (`drawTrack`, `drawStartLine`):** Renders the outer road shadow (`hw + 8`), asphalt polygon (`hw`), soft `hw * 0.7` center sheen, dashed center line every `30` units (`16` units drawn, `14` gap), alternating cream/coral quad curbs every `22` units along both edges, outer barrier rails at `hw + 17` with neon edge trim and square posts every `58` units, and a two-row checkered start strip at `s = 0`.
5. **Lighthouse & Volumetric Beam (`drawLighthouse`, `drawLighthouseBeam`):** Draws the coastal tower at `(1000, -700)` with a ground shadow ellipse, tapered 4-band cream/red masonry, lantern housing with `#ffd58a` `shadowBlur = 26` bloom, and conical roof. `drawLighthouseBeam` sweeps a `1750`-unit-long, `0.52`-radian (`~30°`) cone in `screen` composite mode using a 3-stop linear gradient (`rgba(255,239,190,0.28)` -> `0.11` -> `0`) plus a faint center ray. Unless pinned by `world.beamAngle` in staged shots, the beam oscillates gently at `0.31 rad/s` (`±0.38` rad around the coastline sweep angle).
6. **Scenery & Overhead Gantry (`drawScenery`, `drawStartGantry`):** Places 18 procedural palm trees (`createRng(71)`) alternating sides along the circuit (`halfWidth + 44..70`), plus a sagged catenary string of warm glowing bulbs (`s = -110..250`) along the inside of the start straight. `drawStartGantry` spans across `s = 0` with cyan-lit base pylons, a 3-row checkered bridge, a glowing `SALTWIND` signboard, and an animated 3x5 checkered flag waving via `sin(c * 0.7 + time * 3)`.
7. **Skids, Trails, Dust, Cars, and Sparks:** Draws `world.marks`, speed-gated (`>= 70`) colored wake lines (`drawTrails`), `dust` puffs, sorted `drawCars` (player drawn last so it sits cleanly atop overlapping shadows/aura), and velocity-streaked `spark` lines.
8. **Screen-Space FX (`drawSpeedLines`, `drawConfetti`):** Above `speed = 110` (outside `title`), `drawSpeedLines` renders 28 radial streaks around an elliptical screen ring (`radius 280..369`, `y * 0.55`) in `screen` composite mode. On `finished`, `drawConfetti` renders 150 rotating confetti rectangles across the screen.

### Vehicle Silhouette and Visual Readability

Every buggy in `drawCar` has an offset elliptical shadow, four rounded black wheels, an 8-vertex tapered chassis filled with a `car.color -> car.accent -> car.color` horizontal gradient, a dark cockpit canopy with cyan windshield, a central racing stripe, glowing headlights (`shadowBlur = 9`), red taillights, and a circular roof badge (`7`, `3`, `9`, `4`). Two rivals carry extra silhouette cues (`TIDE` adds a dark rear wing at `x = -27`; `DUNE` adds a wide color-matched tail at `x = -25`), while the player's `SALTWIND` buggy receives a `5px` translucent cyan ellipse ring (`rgba(111,231,221,0.42)`) so it remains unmistakable during tight pack overtakes and dark drifts.

---

## 7. Audio Design and WebAudio Scheduling

### Design Goals and Autoplay Safety

SALTWIND's audio subsystem (`game/src/audio.js`) is deliberately minimal, optional, and non-blocking:

- **Muted by default (`muted = true`):** No `AudioContext` is constructed at boot or during `?shot=` captures. Headless screenshot runners and browsers with strict autoplay policies never encounter suspended-context warnings or stalled initialization.
- **Explicit user toggle (`M`):** Pressing `M` invokes `audio.toggle()`. On the first unmute, `ensure()` creates `window.AudioContext || window.webkitAudioContext` (returning safely if unavailable) and builds the entire synth graph synchronously, then `context.resume()` / `context.suspend()` gates playback on subsequent toggles.

### Synthesis Graph

The audio graph comprises two continuous procedural voices routed directly to `context.destination`:

1. **Engine Synth:** A `sawtooth` `OscillatorNode` initialized at `62 Hz` connected to `engineGain` (`0.025` initial gain). A sawtooth harmonic spectrum provides a warm, buzzy buggy drone without requiring sample files or heavy filter banks.
2. **Tyre Skid Synth:** A `0.5`-second mono `AudioBuffer` filled once at startup with uniform white noise (`Math.random() * 2 - 1`), played by a looping `AudioBufferSourceNode` through a `BiquadFilterNode` configured as a `bandpass` filter centered at `1800 Hz`, feeding `skidGain` (initialized to `0`).

### Frame-Synchronized Parameter Scheduling

Every `requestAnimationFrame` tick in `main.js`, `audio.update(world)` schedules smooth parameter transitions using `AudioParam.setTargetAtTime(target, context.currentTime, timeConstant)`:

- **Engine pitch:** Maps normalized player speed `speed / 430` to `54 + speed * 115` Hz (`54 Hz` idle rumble up to `~182 Hz` under nitro) with an `0.08s` exponential smoothing constant.
- **Engine volume:** Scales `engineGain` between `0.018` at rest and `~0.050` at peak speed (`0.018 + speed * 0.028`) with the same `0.08s` time constant.
- **Skid noise gate:** Sets `skidGain` toward `0.028` when `world.player.drifting` is true and `0` otherwise, using a tighter `0.05s` time constant for crisp drift onset and release without click artifacts.

Using `setTargetAtTime` decouples audio smoothing from display refresh rate (60Hz, 120Hz, or frame drops) and guarantees glitch-free transitions inside the WebAudio rendering thread.

---

## 8. Fixed-Step Loop, Deterministic `?shot=` Staging, and Screenshot Captures

### Fixed-Timestep Simulation Loop

`game/src/main.js` separates simulation rate from display refresh rate using a classic accumulator loop:

- `STEP` is fixed at `1 / 60` seconds (`~16.667 ms`).
- On each `requestAnimationFrame(now)`, elapsed wall time `(now - last) / 1000` is clamped to `0.25s` before adding to `accumulator`, preventing physics runaway or "spiral of death" bursts when switching tabs or waking from sleep.
- `handleActions()` drains the one-shot input bitmask (`ACTION_MUTE`, `ACTION_CONFIRM`, `ACTION_PAUSE`, `ACTION_RESET`) once per visual frame before physics ticks run.
- A `while (accumulator >= STEP)` loop advances `updateRace(world, STEP, input)` in exact `1/60s` increments, then `audio.update(world)` and `renderer.draw(world)` execute once per rAF.

Because `updateRace` always receives `dt = STEP`, vehicle acceleration, AI lookahead, drift charging, and lap timers behave identically on 60Hz, 120Hz, and 144Hz displays.

### Seeded Randomness

`createRng(seed)` in `game/src/rng.js` implements a 32-bit Mulberry32 generator (`(Number(seed) || 1) >>> 0`). `main.js` parses `?seed=<N>` when present, falling back to a random 32-bit integer during normal play. Every non-deterministic gameplay and visual element—particle scatter, AI pressure mistakes, confetti layout, and staged shot spark distributions—draws from `world.rng` (while palm tree placement uses an isolated fixed `createRng(71)` inside `drawScenery` so track foliage never shifts across seeds).

### Deterministic `?shot=` Staging and Handshake

When the URL query contains `?shot=<name>`, `main.js` skips `run()` (no input listeners, no audio initialization, no physics loop) and calls `paintShot(name)`:

1. `stageShot(name, world, seed)` (`game/src/shots.js`) dispatches to `stageRace`, `stageDrift`, `stageFinish`, or `stageTitle` (defaulting unknown names to `race`).
2. Each stager clears transient pools (`resetLook`), pins `world.time`, `world.scene`, `world.race.phase`, and `world.beamAngle` (so the lighthouse cone illuminates the exact framing region), positions all four buggies via `settleCar`, seeds deterministic dust/sparks/skid marks/confetti, and places the chase camera via `placeCamera`.
3. `paintShot` renders `renderer.draw(world)` across two consecutive `requestAnimationFrame` callbacks—ensuring font layout and compositor layers have flushed—and then sets `window.__shotReady = true`.
4. Both live mode and shot mode expose `window.__saltwind = world` on the global object for programmatic inspection.

### Screenshot Manifest and Packaging Caps

`shots.json` defines the four canonical captures:

| Output File | Query String | Staged Scene |
| --- | --- | --- |
| `screenshots/1-race.jpg` | `?shot=race&seed=5` | Mid-race pack battle on Lap 2 (`P2/4`, `148 km/h`, dust + sparks, lighthouse beam sweeping behind). |
| `screenshots/2-drift.jpg` | `?shot=drift&seed=5` | High-angle handbrake drift in P1 (`196 km/h`, `94%` nitro, `0.88` drift charge -> `DRIFT BOOST READY`, 74-segment dual skid arc, cyan + amber sparks). |
| `screenshots/3-finish.jpg` | `?shot=finish&seed=5` | Finish line classification (`P2`, `1:42.35` total, `0:31.82` best lap, 4-row results table, 150 confetti pieces, buggies parked beyond the checkered flag). |
| `screenshots/4-title.jpg` | `?shot=title&seed=5` | Title screen over the parked start grid, glowing `SALTWIND` wordmark, control legend, and start gantry. |

`main.ts` copies `game/` and `screenshots/` into `/output` (or `MAKEFUN_OUTPUT_DIR`) and invokes `buildDossier` from `vendor/makefun-game.ts` against strict distribution limits: `text_max_bytes: 163840`, `screenshots: { max: 4, max_bytes: 262144 }`, `game_max_files: 993`, `game_max_bytes: 50331648`, and `game_path_max_bytes: 1000`. All four existing JPEGs (`78K`–`98K`) sit comfortably below the `256 KiB` per-image cap.

---

## 9. Performance, Resize, Input Handling, and Accessibility

### Performance Profile

- **Bounded simulation pools:** Active particles are hard-capped at `400` entries (oldest trimmed in `updateParticles`), skid marks at `700` entries (`80` spliced when exceeded), and finish confetti at `150` entries.
- **Spatial query cost:** `track.nearest(x, y)` scans all `360` centerline segments linearly. During a `racing` tick, `stepCar` calls `nearest` 4 times and `driveAI` calls it 3 times—`7 * 360 = 2,520` segment projections per `1/60s` tick (`151,200/s`), which is trivial for modern JS engines but scales linearly with `samplesPerSegment`.
- **Per-frame Canvas 2D draw work:** Every frame rebuilds and strokes/fills the entire circuit (`~204` quad curb paths, `~148` dashed centerline strokes, barrier polylines), 24 animated 92-vertex sea waves, `shadowBlur` effects (headlights, lighthouse lantern, string bulbs, HUD text glows), and particle/skid loops. No offscreen canvas caching is used for static terrain or asphalt, trading extra per-frame path commands (~500–600 canvas draw calls/frame) for zero texture memory overhead and crisp vector scaling at any zoom.

### Viewport and Resize Behavior

The canvas backing store is fixed once at startup in `createRenderer(canvas)` to `1280x720` (`VIEW.width`, `VIEW.height`), while CSS in `game/index.html` stretches `#game` to `position: fixed; inset: 0; width: 100vw; height: 100vh;`.

- **Strength:** Every HUD coordinate, font size, and shot framing remains invariant regardless of host window size.
- **Trade-off:** There is no `ResizeObserver`, `window.resize` listener, `devicePixelRatio` scaling, or CSS `object-fit: contain` letterboxing. On non-16:9 windows (e.g., ultrawide monitors or tall portrait panes), the image stretches anisotropically to fill `100vw x 100vh`, and on HiDPI displays the `1280x720` backing store upscales via browser bilinear filtering.

### Input Handling and Lifecycle

`game/src/input.js` manages two distinct input channels:

- **Continuous controls (`controls()`):** Queries a `held` `Set` of `event.code` values for throttle (`KeyW`, `ArrowUp`), brake/reverse (`KeyS`, `ArrowDown`), steering (`KeyA`/`ArrowLeft` vs. `KeyD`/`ArrowRight`, canceling cleanly when both are held), handbrake (`Space`), and nitro (`ShiftLeft`, `ShiftRight`).
- **One-shot discrete actions (`takeActions()`):** Bitmask flags `ACTION_CONFIRM` (`Enter` or canvas `pointerdown`), `ACTION_PAUSE` (`KeyP`), `ACTION_RESET` (`KeyR`), and `ACTION_MUTE` (`KeyM`). Keydown ignores `event.repeat` so holding `P` or `M` never strobes pause or mute.
- **Browser hygiene:** Calls `event.preventDefault()` on all `GAME_KEYS` (stopping `Space` and arrow keys from scrolling), clears `held` on `window.blur` (preventing stuck throttle/steer when alt-tabbing), focuses the canvas on `pointerdown`, and auto-pauses an active `racing` phase on `document.visibilitychange` when `document.hidden` becomes `true`.

### Accessibility

- **Keyboard-first playability:** Every menu transition (`Enter`), driving control, checkpoint recovery (`R`), pause (`P`), and audio toggle (`M`) operates solely from keyboard without requiring mouse precision. Clicking/tapping the canvas also acts as `ACTION_CONFIRM` on title/finish screens.
- **Semantic canvas and live status region:** `<canvas id="game">` carries `tabindex="0"` and a descriptive `aria-label`, paired with `<p id="status" role="status" aria-live="polite">` styled as a visually hidden 1x1 screen-reader region. `announce()` updates `#status` on boot (`"Saltwind. Press Enter to race."`), race start (`"Three laps. Go."`), pause/resume (`"Paused."` / `"Racing."`), mute toggle (`"Muted."` / `"Sound on."`), and checkpoint reset (`"Reset to the last checkpoint."`).
- **Visual contrast and touch safety:** `touch-action: none` prevents unintended browser pinch/scroll gestures on touchscreens; HUD panels use `78%` dark opacity behind `#fff4df` primary text and bright cyan/amber/coral accents.
- **Current accessibility gaps:** There are no on-screen touch controls for mobile play, no user-remappable bindings, no reduced-motion toggle for speed lines/camera shake/confetti, and `finishRace()` does not call `announce()` to report the player's final placement and total time to screen readers.

---

## 10. Test Plan: Four Screenshots and Full Race

### Pre-Flight Environment Checks

1. Start the static server (`node serve.ts`) and verify `http://localhost:8080/` returns `200 OK` with `text/html; charset=utf-8`, `text/javascript; charset=utf-8` for `src/*.js`, and zero console errors or 404 requests.
2. Run `node main.ts` against a temporary `MAKEFUN_OUTPUT_DIR` to confirm `dossier.json` builds cleanly with exit code `0` and zero `DossierError` cap violations.

### Per-Screenshot Verification Plan (`1280x720` Viewport)

For each entry in `shots.json`, open the exact URL in a `1280x720` browser context, wait until `window.__shotReady === true`, inspect `window.__saltwind`, and verify both pixel composition and DOM/state invariants:

1. **`1-race.jpg` (`?shot=race&seed=5`):**
   - **State invariants:** `world.scene === 'race'`, `world.race.phase === 'racing'`, `world.player.lap === 2`, `world.race.position === 2`, `world.player.nitro === 50`, `world.particles.length === 60` (46 dust + 14 sparks), `world.marks.length === 0`.
   - **Visual assertions:** `SALTWIND` (#7 cyan) sits slightly right of center in P2 chasing `MIRAGE` (#3 coral, P1) ahead and `TIDE` (#4 violet) further up-track while `DUNE` (#9 amber, P3) trails closely behind. Dusk gradient, glowing setting sun, shoreline, and angled lighthouse cone appear cleanly above/around the track. Top-left board shows `2/3` and `2/4` with `LAP 0:31.42` / `BEST 0:30.18`; top-right `THE FIELD` lists `MIRAGE`, `SALTWIND`, `DUNE`, `TIDE`; speedometer reads `148 KM/H` with half-filled amber nitro bar; no `GO` or pause overlay.
   - **Regression target:** Pixel-identical repeatability across two reloads with `seed=5`, verifying Mulberry32 scatter and camera framing.

2. **`2-drift.jpg` (`?shot=drift&seed=5`):**
   - **State invariants:** `world.scene === 'drift'`, `world.race.phase === 'racing'`, `world.player.drifting === true`, `world.player.driftCharge === 0.88`, `world.player.nitro === 94`, `world.marks.length === 148` (74 pairs), `world.particles.length === 94` (58 dust + 36 sparks).
   - **Visual assertions:** Player buggy is yawed `+0.58 rad` relative to the curve tangent in P1 ahead of the pack, leaving a sweeping double rubber arc behind its rear axle, dense sand-dust plumes, and mixed cyan/amber sparks. Speedometer reads `196 KM/H` with a near-full amber nitro bar, `DRIFT BOOST READY` label in cyan, and the `3px` cyan drift-charge strip at `88%` width. Screen-space speed lines frame the periphery.
   - **Regression target:** Ensures `driftCharge > 0.18` HUD threshold, dual skid-mark curve geometry, and speed-line gating (`speed > 110` world units).

3. **`3-finish.jpg` (`?shot=finish&seed=5`):**
   - **State invariants:** `world.scene === 'finished'`, `world.race.phase === 'finished'`, `world.player.finished === true`, `world.race.position === 2`, `world.race.results.length === 4`, `world.confetti.length === 150`.
   - **Visual assertions:** Camera looks across the checkered start/finish gantry and waving flag where the buggies have crossed the line. The centered `RACE COMPLETE` panel carries a silver (`#cfd6e6`) left border and `P2` headline, `TOTAL TIME 1:42.35`, `BEST LAP 0:31.82`, 4-row classification (`1 MIRAGE 1:40.98`, `2 SALTWIND 1:42.35`, `3 DUNE 1:43.70`, `4 TIDE 1:45.10`) with the player row highlighted in cyan, pulsing `PRESS ENTER TO RACE AGAIN` prompt, and 150 confetti pieces layered above the results panel.
   - **Regression target:** Confirms results overlay does not clip corner HUD panels and `stageResults` order matches `playerPlace = 2`.

4. **`4-title.jpg` (`?shot=title&seed=5`):**
   - **State invariants:** `world.scene === 'title'`, `world.race.phase === 'title'`, `world.race.position === 4`, `world.player.lap === 1`, `world.player.nitro === 52`.
   - **Visual assertions:** All four buggies sit stationary on the start grid ahead of `s = 0` under the gantry and string bulbs; no race HUD panels, minimap, or speedometer are drawn. `SALTWIND` gradient wordmark, `THE NIGHT RUN` subtitle, 6-item keybind legend, pulsing `PRESS ENTER TO RACE`, and footer text sit legibly over the translucent vertical veil.
   - **Regression target:** Verifies title suppression of speed lines and race HUD, plus grid symmetry on the coastal straight.

### Full-Race End-to-End Verification Plan

1. **Boot & Title:** Load `http://localhost:8080/` without query params. Confirm `#status` reads `"Saltwind. Press Enter to race."`, `audio.muted` starts `true`, and pressing `A`/`D`/`W`/`Space` on the title screen does not move cars before `Enter`.
2. **Launch & Countdown:** Press `Enter` (or click canvas). Verify `world.race.phase === 'countdown'`, `countdown` counts down from `3` to `0` over 3.0 seconds while camera eases onto the player, cars remain stationary during countdown, `GO` displays for `0.85s` after `racing` begins, and `raceTime` starts at `0`.
3. **Driving, Steering & Reverse:** Hold `W` to accelerate up to `~292 km/h` (`430` world units/s); release to verify rolling coast decay; hold `S` to brake sharply then transition into reverse (`vLong < 0`) with inverted steering; hold `W` + `S` simultaneously to confirm braking takes precedence.
4. **Handbrake Drift & Boost:** Enter the dune hairpin at `> 200 km/h`, hold `Space` + `A`/`D`, and confirm `player.drifting` turns `true`, `driftCharge` climbs, skid marks append to `world.marks`, and releasing `Space` once `driftCharge > 0.18` triggers a visible speed burst, `+nitro`, and 12 cyan sparks.
5. **Nitro & Regen:** On the straight, hold `Shift` and confirm `player.boosting === true`, top speed exceeds `292 km/h` up to `~325 km/h`, `nitro` drains at `~31/s`, and releasing `Shift` regenerates `nitro` at `~2.4/s` up to `100`.
6. **Wall & Car Collisions:** Scrape the outer barrier (`|offset| > 85`) to confirm position clamping, bounce damping, sparks, and camera shake; bump a rival buggy to confirm symmetric separation, momentum transfer, sparks, and shake without cars tunneling through each other.
7. **Checkpoints, Laps & Recovery (`R`):** Drive 3 full laps while staying within the centerline corridor at each of the 8 checkpoints (`|offset| <= 18` at checkpoint stations—see Section 11). Verify `nextCheckpoint` increments `1 -> 8`, `LAP 2 / 3` and `FINAL LAP` banners appear for `1.4s`, `lastLapTime` and `bestLapTime` update accurately, and pressing `R` returns the player to `lastCheckpointS` with `"BACK ON THE LINE"` banner and `#status` update.
8. **Pause, Focus & Audio:** Press `P` during `countdown` and `racing` to confirm simulation freezes (`raceTime` stops) and resumes to the prior `pausedFrom` phase; switch browser tabs to verify `visibilitychange` auto-pauses; press `M` to unmute, confirm engine pitch tracks speed and bandpass skid noise plays only during `drifting`, and press `M` again to suspend cleanly.
9. **Finish & Restart:** Cross the finish line on Lap 3, verify `phase === 'finished'`, podium placement matches `world.player.place`, 150 confetti pieces fall cleanly, and pressing `Enter` restarts a clean Lap 1 countdown with cleared skid marks, particles, and lap timers.

---

## 11. What Was Rejected, What Remains Rough, and Why

### Rejected Designs and Conscious Trade-Offs

- **Offscreen track/terrain baking:** Pre-rendering the entire `3600x2500` desert and sea into an offscreen canvas would cut per-frame draw calls, but would require multi-megabyte backing textures, careful resolution management under dynamic camera zoom (`0.78..0.94`), and extra complexity to animate the 24 shoreline waves. Redrawing vector paths directly keeps the codebase small and keeps vectors sharp under zoom.
- **Multi-tire Pacejka physics:** Modeling four independent wheel slip angles, weight transfer, and suspension roll adds tuning surface without improving top-down arcade feel. The forward/lateral split in `car.js` delivers readable oversteer and instant counter-steer recovery in ~120 lines.
- **AI rubber-banding:** Catch-up cheats make overtakes feel unearned and undermine lap-time comparisons. Pure-pursuit with personality spread (`lane`, `nerve`, `boostBias`) and seeded wobble keeps races fair and replayable.
- **DOM/CSS overlay HUD:** Splitting telemetry into HTML elements would ease screen-reader text exposure, but decouples HUD scaling from the `1280x720` canvas and complicates single-canvas screenshot capture. Drawing HUD panels onto the canvas guarantees WYSIWYG parity between live play and `screenshots/*.jpg`.
- **Pre-recorded audio assets or multi-track BGM:** External `.wav`/`.mp3` files bloat bundle bytes and risk CORS/decoding delays during startup. Two procedural WebAudio nodes (`sawtooth` engine + filtered white-noise skid) keep `game/` pure text and zero-latency.

### What Remains Rough and Why

1. **Strict Checkpoint Centerline Guard (`game/src/race.js`):** In `checkCheckpoints`, the condition `near.distance > 18` sits alongside `Math.abs(near.offset) > world.track.halfWidth - 8` (`68`). Because `track.nearest` projects onto the centerline, `near.distance` equals `Math.abs(near.offset)` anywhere along straight or gently curved segments. Consequently, a player or AI car taking a wide outside/inside line (`|offset| > 18`) across any of the 8 checkpoints silently fails to register that checkpoint—even though the track half-width is `76`! Changing or removing the `near.distance > 18` check was intentionally avoided here to preserve existing runtime behavior, so players and test runs should stay near the dashed centerline when crossing gates until a future patch drops that redundant distance check.
2. **Barrier Physics vs. Visual Geometry Offset (`config.js`, `car.js`, `render.js`):** `TRACK.barrierGap` is declared as `18` in `config.js` and `render.js` draws the physical barrier rails at `halfWidth + 17` (`93`), yet `stepCar` clamps collisions at `wall = track.halfWidth + 9` (`85`), leaving an 8-unit visual gap between where the car bounces and the painted rail. Similarly, `CAR.steerGrip` (`0.82`) is defined in `config.js` but never referenced in `car.js`.
3. **AI Mistake Double-Decrement and Nitro Initializer Drift (`ai.js`, `race.js`):** In `driveAI`, `car.ai.mistake -= dt` executes unconditionally before checking `if (car.ai.mistake > 0)` and then executes a second time inside the `if` block, cutting active wobble durations in half. In addition, `createCar` initializes rival `nitro` to `64` while `resetGrid` resets rivals to `66` (both functionally fine, though mildly inconsistent).
4. **Finished-Car Collisions and Camera/Results Staging Quirks (`car.js`, `shots.js`, `hud.js`):** `collideCars` still runs physical separation and sparks against cars with `car.finished === true`, meaning a stopped finisher sitting just past `s = 0` can bump late arrivals. In `stageFinish` (`shots.js`), lines after `placeCamera` overwrite `camera.x/y` with `- q.tx * 0` (a harmless no-op leftover from camera framing tweaks). In `drawResults` (`hud.js`), the fallback dummy classification array has only 2 entries if `results` is ever empty, though live finishes and `stageResults` always populate 4.
5. **Missing Discrete Audio Cues (`audio.js`):** The WebAudio graph covers continuous engine pitch and skid noise well, but lacks one-shot cues for countdown tones, `GO`, lap completion chimes, nitro ignition, and barrier/car impacts.
6. **Aspect Stretching and Mobile/A11y Polish (`index.html`, `render.js`, `input.js`):** Stretching a fixed `1280x720` canvas across `100vw x 100vh` distorts circles on non-16:9 screens and omits HiDPI crispness; mobile visitors have no virtual steering/pedal controls; and `finishRace()` omits an `announce()` summary for screen-reader users.
