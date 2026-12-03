// The race director: grid, countdown, ordered checkpoints, lap times, positions,
// the finish and the results. It advances every car once per fixed step.

import { CAR_PROFILES, LAPS, CAR } from './config.js';
import { createCar, placeCar, collideCars, updateParticles } from './car.js';
import { createAI, driveAI } from './ai.js';
import { createCamera, updateCamera } from './camera.js';
import { createTrack } from './track.js';

export function createWorld(seed, rng) {
  const track = createTrack();
  const cars = [
    createCar(CAR_PROFILES[0], true),
    createCar(CAR_PROFILES[1], false),
    createCar(CAR_PROFILES[2], false),
    createCar(CAR_PROFILES[3], false),
  ];
  cars[1].ai = createAI({ lane: -8, nerve: 0.72, boostBias: 0.7 });
  cars[2].ai = createAI({ lane: 9, nerve: 0.52, boostBias: 0.45 });
  cars[3].ai = createAI({ lane: 2, nerve: 0.86, boostBias: 0.9 });
  const world = {
    seed,
    rng,
    track,
    cars,
    player: cars[0],
    rivals: cars.slice(1),
    camera: createCamera(),
    race: {
      phase: 'title',
      countdown: 3,
      raceTime: 0,
      position: 4,
      results: [],
      message: '',
      messageTime: 0,
    },
    scene: 'title',
    time: 0,
    particles: [],
    marks: [],
    confetti: [],
    shake: 0,
    flash: 0,
  };
  resetGrid(world);
  return world;
}

export function resetGrid(world) {
  const grid = [
    [178, -1],
    [178, 1],
    [142, 0],
    [98, 0],
  ];
  for (let i = 0; i < world.cars.length; i++) {
    const car = world.cars[i];
    const [s, side] = grid[i];
    placeCar(car, world.track, s, side * 24, 0);
    car.lap = 1;
    car.nextCheckpoint = 1;
    car.lastCheckpointS = 0;
    car.lapStartTime = 0;
    car.lastLapTime = null;
    car.bestLapTime = null;
    car.totalTime = 0;
    car.finished = false;
    car.finishTime = null;
    car.place = i + 1;
    car.nitro = i === 0 ? 52 : 66;
    car.driftCharge = 0;
    car.drifting = false;
    car.boosting = false;
    car.progress = 0;
    car.speed = 0;
    car.vLong = 0;
    car.vLat = 0;
  }
  world.particles.length = 0;
  world.marks.length = 0;
  world.confetti.length = 0;
  world.race.phase = 'countdown';
  world.race.countdown = 3;
  world.race.raceTime = 0;
  world.race.position = 4;
  world.race.results = [];
  world.race.message = '';
  world.race.messageTime = 0;
  world.shake = 0;
  world.flash = 0;
  world.scene = 'race';
}

export function beginRace(world) {
  resetGrid(world);
  const p = world.track.pointAt(98, 0);
  world.camera.x = p.x + p.q.tx * 120;
  world.camera.y = p.y + p.q.ty * 120;
  world.camera.angle = Math.atan2(p.q.ty, p.q.tx);
  world.camera.zoom = 0.91;
  world.camera.look = 120;
  world.camera.shake = 0;
  world.race.phase = 'countdown';
}

export function updateRace(world, dt, input) {
  if (world.race.phase === 'paused') return;
  world.time += dt;
  world.camera.shakeTime += dt;
  world.race.messageTime = Math.max(0, world.race.messageTime - dt);

  if (world.race.phase === 'countdown') {
    world.race.countdown -= dt;
    updateCamera(world, dt);
    if (world.race.countdown <= 0) {
      world.race.phase = 'racing';
      world.race.raceTime = 0;
      for (const car of world.cars) car.lapStartTime = 0;
    }
    return;
  }

  if (world.race.phase === 'racing') {
    world.race.raceTime += dt;
    const playerControls = input.controls();
    for (const car of world.cars) {
      const controls = car.isPlayer ? playerControls : driveAI(world, car, dt);
      stepCarControlled(world, car, controls, dt);
    }
    collideCars(world);
    for (const car of world.cars) checkCheckpoints(world, car);
    updatePositions(world);
    updateParticles(world, dt);
    updateCamera(world, dt);
    world.race.position = world.player.place;
    if (world.player.finished) finishRace(world);
    return;
  }

  if (world.race.phase === 'finished') {
    updateParticles(world, dt);
    updateCamera(world, dt);
  }
}

// Kept in one place so car.js stays about a single car's physics.
function stepCarControlled(world, car, controls, dt) {
  const mod = car;
  // The actual physics call is imported below to keep the director readable.
  return applyCarStep(world, mod, controls, dt);
}

import { stepCar } from './car.js';
function applyCarStep(world, car, controls, dt) {
  stepCar(world, car, controls, dt);
}

function checkCheckpoints(world, car) {
  if (car.finished) return;
  const near = car.near || world.track.nearest(car.x, car.y);
  if (near.distance > 18 || Math.abs(near.offset) > world.track.halfWidth - 8) return;
  const targetIndex = car.nextCheckpoint % world.track.checkpoints.length;
  const targetS = world.track.checkpointS(targetIndex);
  const gap = Math.min(world.track.forwardDistance(near.s, targetS), world.track.forwardDistance(targetS, near.s));
  if (gap > 20 || car.speed < 8) return;

  if (car.nextCheckpoint < world.track.checkpoints.length) {
    car.nextCheckpoint++;
    car.lastCheckpointS = targetS;
    car.progress = (car.lap - 1) * world.track.length + near.s;
    return;
  }

  const lapTime = world.race.raceTime - car.lapStartTime;
  car.lastLapTime = lapTime;
  car.bestLapTime = car.bestLapTime === null ? lapTime : Math.min(car.bestLapTime, lapTime);
  car.lapStartTime = world.race.raceTime;
  car.lastCheckpointS = 0;
  world.flash = car.isPlayer ? 0.35 : world.flash;
  if (car.lap >= LAPS) {
    car.finished = true;
    car.finishTime = world.race.raceTime;
    car.totalTime = world.race.raceTime;
    car.lap = LAPS;
  } else {
    car.lap++;
    car.nextCheckpoint = 1;
    if (car.isPlayer) {
      world.race.message = car.lap === LAPS ? 'FINAL LAP' : `LAP ${car.lap} / ${LAPS}`;
      world.race.messageTime = 1.4;
    }
  }
}

export function updatePositions(world) {
  const order = [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  for (let i = 0; i < order.length; i++) {
    order[i].place = i + 1;
    if (order[i].isPlayer) world.race.position = i + 1;
  }
}

function finishRace(world) {
  world.race.phase = 'finished';
  world.scene = 'finished';
  const order = [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  world.race.results = order.map((car, i) => ({
    place: i + 1,
    name: car.name,
    color: car.color,
    total: car.finished ? car.finishTime : world.race.raceTime,
    best: car.bestLapTime,
    player: car.isPlayer,
  }));
  world.race.position = world.player.place;
  spawnConfetti(world);
}

export function spawnConfetti(world) {
  world.confetti.length = 0;
  const colors = ['#6fe7dd', '#ff6f7d', '#ffc857', '#b28dff', '#fff4df', '#ffbd6a'];
  for (let i = 0; i < 150; i++) {
    world.confetti.push({
      x: world.rng.range(40, 1240),
      y: world.rng.range(-260, 20),
      vy: world.rng.range(55, 150),
      w: world.rng.range(5, 11),
      h: world.rng.range(8, 18),
      color: world.rng.pick(colors),
      rot: world.rng.range(0, Math.PI * 2),
      spin: world.rng.range(-7, 7),
      life: 0,
      phase: world.rng.range(0, Math.PI * 2),
    });
  }
}

/** A rough classification after a staged finish. */
export function stageResults(world, playerPlace, total, best) {
  const names = [
    { name: 'MIRAGE', color: '#ff6f7d' },
    { name: 'SALTWIND', color: '#6fe7dd' },
    { name: 'DUNE', color: '#ffc857' },
    { name: 'TIDE', color: '#b28dff' },
  ];
  const order = playerPlace === 1
    ? [names[1], names[0], names[2], names[3]]
    : [names[0], names[1], names[2], names[3]];
  world.race.results = order.map((entry, i) => ({
    place: i + 1,
    name: entry.name,
    color: entry.color,
    total: total + i * 1.37,
    best: best + i * 0.4,
    player: entry.name === 'SALTWIND',
  }));
  world.race.position = playerPlace;
}

export { CAR };
