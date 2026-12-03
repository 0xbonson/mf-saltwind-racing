// The four deterministic poses the screenshot driver asks for. Each one stages a
// full world state, then main paints it twice and sets window.__shotReady.

import { CAR_PROFILES, LAPS, LIGHTHOUSE, KMH } from './config.js';
import { placeCar, spawnSparks } from './car.js';
import { placeCamera } from './camera.js';
import { stageResults, spawnConfetti } from './race.js';

function resetLook(world) {
  world.particles.length = 0;
  world.marks.length = 0;
  world.confetti.length = 0;
  world.shake = 0;
  world.flash = 0;
  world.race.messageTime = 0;
}

function settleCar(world, car, s, offset, speed, yaw = 0) {
  placeCar(car, world.track, s, offset, speed, yaw);
  car.near = world.track.nearest(car.x, car.y);
  car.progress = (car.lap - 1) * world.track.length + car.near.s;
  car.speed = speed;
  car.lastCheckpointS = car.near.s;
}

function setTimes(world, lap, last, best, total) {
  const player = world.player;
  player.lap = lap;
  player.lastLapTime = last;
  player.bestLapTime = best;
  player.totalTime = total;
  world.race.raceTime = total;
  world.race.position = player.place;
}

function stageRace(world, seed) {
  resetLook(world);
  const L = world.track.length;
  const s = L * 0.315;
  const player = world.player;
  const [mirage, dune, tide] = world.rivals;

  world.scene = 'race';
  world.race.phase = 'racing';
  world.race.countdown = 0;
  world.time = 5.2;
  world.beamAngle = Math.atan2(-500 - LIGHTHOUSE.y, 380 - LIGHTHOUSE.x);

  player.place = 2;
  player.lap = 2;
  player.nextCheckpoint = 4;
  player.nitro = 50;
  player.driftCharge = 0.18;
  settleCar(world, player, s, 8, 148 / KMH, 0.035);
  setTimes(world, 2, 31.42, 30.18, 62.87);

  mirage.place = 1;
  mirage.lap = 2;
  mirage.nextCheckpoint = 4;
  settleCar(world, mirage, s + 48, -18, 154 / KMH, -0.02);
  mirage.totalTime = 62.41;

  dune.place = 3;
  dune.lap = 2;
  dune.nextCheckpoint = 3;
  settleCar(world, dune, s - 30, 22, 144 / KMH, 0.08);
  dune.totalTime = 63.1;

  tide.place = 4;
  tide.lap = 2;
  tide.nextCheckpoint = 3;
  settleCar(world, tide, s + 118, -30, 146 / KMH, 0);
  tide.totalTime = 63.7;

  for (let i = 0; i < 46; i++) {
    const back = s - 34 - i * 2.6;
    const p = world.track.pointAt(back, -20 + (i % 5) * 2);
    world.particles.push({
      x: p.x + world.rng.range(-8, 8),
      y: p.y + world.rng.range(-8, 8),
      vx: world.rng.range(-20, 20),
      vy: world.rng.range(-20, 20),
      life: world.rng.range(0.3, 0.9),
      maxLife: 0.9,
      size: world.rng.range(5, 14),
      color: '#cfaa90',
      kind: 'dust',
    });
  }
  for (let i = 0; i < 14; i++) {
    const p = world.track.pointAt(s - 8 - i * 2, 12);
    world.particles.push({
      x: p.x + world.rng.range(-5, 5),
      y: p.y + world.rng.range(-5, 5),
      vx: world.rng.range(-80, 80),
      vy: world.rng.range(-80, 80),
      life: world.rng.range(0.2, 0.55),
      maxLife: 0.55,
      size: world.rng.range(1, 2.5),
      color: '#ffcc7a',
      kind: 'spark',
    });
  }

  placeCamera(world, s + 18, 118, 0.91);
  world.camera.shake = 0.24;
  world.shake = 0.24;
  world.player.boosting = false;
}

function stageDrift(world, seed) {
  resetLook(world);
  const L = world.track.length;
  const s = L * 0.395;
  const player = world.player;
  const [mirage, dune, tide] = world.rivals;

  world.scene = 'drift';
  world.race.phase = 'racing';
  world.race.countdown = 0;
  world.time = 7.4;
  world.beamAngle = Math.atan2(-470 - LIGHTHOUSE.y, 500 - LIGHTHOUSE.x);

  player.place = 1;
  player.lap = 2;
  player.nextCheckpoint = 4;
  player.nitro = 94;
  player.driftCharge = 0.88;
  player.drifting = true;
  settleCar(world, player, s, 18, 196 / KMH, 0.58);
  player.vx = Math.cos(player.angle - 0.18) * (196 / KMH);
  player.vy = Math.sin(player.angle - 0.18) * (196 / KMH);
  setTimes(world, 2, 29.86, 29.21, 58.74);

  mirage.place = 2;
  mirage.lap = 2;
  settleCar(world, mirage, s - 74, -30, 170 / KMH, -0.04);
  dune.place = 3;
  dune.lap = 2;
  settleCar(world, dune, s - 128, 26, 168 / KMH, 0.02);
  tide.place = 4;
  tide.lap = 2;
  settleCar(world, tide, s - 186, -2, 172 / KMH, 0);

  // A long double arc of rubber laid through the corner.
  for (let i = 0; i < 74; i++) {
    const t = i / 73;
    const back = s - 220 + t * 220;
    const arc = Math.sin(t * Math.PI) * 34;
    for (const side of [-1, 1]) {
      const a = world.track.pointAt(back, 16 + arc + side * 6);
      const b = world.track.pointAt(back - 3.6, 16 + Math.sin((t + 0.02) * Math.PI) * 34 + side * 6);
      world.marks.push({
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        width: 4.2 + (i % 3) * 0.8,
        alpha: 0.26 + (i % 5) * 0.035,
      });
    }
  }

  for (let i = 0; i < 58; i++) {
    const back = s - 30 - (i % 9) * 5;
    const p = world.track.pointAt(back, 14 + (i % 6) * 4);
    world.particles.push({
      x: p.x + world.rng.range(-7, 7),
      y: p.y + world.rng.range(-7, 7),
      vx: world.rng.range(-50, 50),
      vy: world.rng.range(-50, 50),
      life: world.rng.range(0.25, 0.8),
      maxLife: 0.8,
      size: world.rng.range(6, 16),
      color: '#d5ad91',
      kind: 'dust',
    });
  }
  for (let i = 0; i < 36; i++) {
    const p = world.track.pointAt(s - 18 - (i % 7) * 4, 14 + (i % 4) * 7);
    world.particles.push({
      x: p.x,
      y: p.y,
      vx: world.rng.range(-170, 170),
      vy: world.rng.range(-170, 170),
      life: world.rng.range(0.2, 0.62),
      maxLife: 0.62,
      size: world.rng.range(1.2, 3.4),
      color: i % 3 === 0 ? '#6fe7dd' : '#ffc36c',
      kind: 'spark',
    });
  }

  placeCamera(world, s - 60, 132, 0.93);
  world.camera.shake = 0.66;
  world.shake = 0.66;
}

function stageFinish(world, seed) {
  resetLook(world);
  const L = world.track.length;
  const player = world.player;
  const [mirage, dune, tide] = world.rivals;

  world.scene = 'finished';
  world.race.phase = 'finished';
  world.time = 9.1;
  world.beamAngle = Math.atan2(160 - LIGHTHOUSE.y, -520 - LIGHTHOUSE.x);
  world.race.raceTime = 102.35;

  player.place = 2;
  player.lap = LAPS;
  player.finished = true;
  player.finishTime = 102.35;
  player.totalTime = 102.35;
  player.bestLapTime = 31.82;
  player.lastLapTime = 32.04;
  settleCar(world, player, 78, 2, 42, 0.02);
  player.finished = true;

  mirage.place = 1;
  mirage.lap = LAPS;
  mirage.finished = true;
  mirage.finishTime = 100.98;
  mirage.totalTime = 100.98;
  settleCar(world, mirage, 124, -20, 48, -0.04);

  dune.place = 3;
  dune.lap = LAPS;
  dune.finished = true;
  dune.finishTime = 103.7;
  dune.totalTime = 103.7;
  settleCar(world, dune, 44, 24, 38, 0.04);

  tide.place = 4;
  tide.lap = LAPS;
  tide.finished = true;
  tide.finishTime = 105.1;
  tide.totalTime = 105.1;
  settleCar(world, tide, 158, -6, 54, 0);

  stageResults(world, 2, 102.35, 31.82);
  spawnConfetti(world);
  for (const c of world.confetti) {
    c.y = world.rng.range(30, 680);
    c.life = world.rng.range(0, 4);
  }

  for (let i = 0; i < 40; i++) {
    const p = world.track.pointAt(26 + i * 3.4, -52 + (i % 4) * 7);
    world.particles.push({
      x: p.x,
      y: p.y,
      vx: world.rng.range(-50, 50),
      vy: world.rng.range(-50, 50),
      life: world.rng.range(0.5, 1.4),
      maxLife: 1.4,
      size: world.rng.range(1, 3),
      color: i % 2 === 0 ? '#ffd36e' : '#6fe7dd',
      kind: 'spark',
    });
  }

  placeCamera(world, L - 26, 84, 0.86);
  // Sit beyond the line looking back at the flag and the three finished buggies.
  const q = world.track.pointAt(L - 70, 0).q;
  world.camera.x = world.track.pointAt(L - 70, 0).x - q.tx * 0;
  world.camera.y = world.track.pointAt(L - 70, 0).y - q.ty * 0;
  world.camera.angle = Math.atan2(q.ty, q.tx);
  world.camera.zoom = 0.86;
  world.camera.look = 130;
  world.camera.shake = 0;
  world.shake = 0;
}

function stageTitle(world, seed) {
  resetLook(world);
  const L = world.track.length;
  const player = world.player;
  const [mirage, dune, tide] = world.rivals;

  world.scene = 'title';
  world.race.phase = 'title';
  world.time = 2.4;
  world.beamAngle = Math.atan2(120 - LIGHTHOUSE.y, -500 - LIGHTHOUSE.x);
  world.race.raceTime = 0;
  world.race.position = 4;

  player.place = 4;
  player.lap = 1;
  player.nextCheckpoint = 1;
  settleCar(world, player, 26, 0, 0, 0);
  player.nitro = 52;

  mirage.place = 1;
  mirage.lap = 1;
  mirage.nextCheckpoint = 1;
  settleCar(world, mirage, 164, -24, 0, 0);
  dune.place = 2;
  dune.lap = 1;
  dune.nextCheckpoint = 1;
  settleCar(world, dune, 164, 24, 0, 0);
  tide.place = 3;
  tide.lap = 1;
  tide.nextCheckpoint = 1;
  settleCar(world, tide, 128, 0, 0, 0);

  placeCamera(world, L - 265, 70, 0.81);
  world.camera.angle = Math.atan2(world.track.at(L - 195).ty, world.track.at(L - 195).tx);
  world.camera.shake = 0;
  world.shake = 0;
}

export function stageShot(name, world, seed) {
  switch (name) {
    case 'race':
      stageRace(world, seed);
      return { screen: 'race', name };
    case 'drift':
      stageDrift(world, seed);
      return { screen: 'race', name };
    case 'finish':
      stageFinish(world, seed);
      return { screen: 'finished', name };
    case 'title':
      stageTitle(world, seed);
      return { screen: 'title', name };
    default:
      stageRace(world, seed);
      return { screen: 'race', name: 'race' };
  }
}
