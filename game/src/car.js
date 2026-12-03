// Buggy physics: a forward/lateral velocity split gives grip, slip and a readable
// handbrake drift. Walls, dust, sparks and car-to-car contact all live here too.

import { CAR, KMH } from './config.js';

export function createCar(profile, isPlayer) {
  return {
    ...profile,
    isPlayer: Boolean(isPlayer),
    x: 0,
    y: 0,
    angle: 0,
    vx: 0,
    vy: 0,
    speed: 0,
    vLong: 0,
    vLat: 0,
    nitro: isPlayer ? 52 : 64,
    driftCharge: 0,
    drifting: false,
    boosting: false,
    lap: 1,
    nextCheckpoint: 1,
    lastCheckpointS: 0,
    lapStartTime: 0,
    lastLapTime: null,
    bestLapTime: null,
    totalTime: 0,
    finished: false,
    finishTime: null,
    place: 4,
    progress: 0,
    near: null,
    dustTimer: 0,
    ai: null,
  };
}

/** Place a car on the ribbon for a staged scene, or for the grid. */
export function placeCar(car, track, s, offset, speed = 0, yaw = 0) {
  const p = track.pointAt(s, offset);
  const q = p.q;
  car.x = p.x;
  car.y = p.y;
  car.angle = Math.atan2(q.ty, q.tx) + yaw;
  car.vx = q.tx * speed;
  car.vy = q.ty * speed;
  car.speed = speed;
  car.vLong = speed;
  car.vLat = 0;
  car.s = q.s;
  car.lastCheckpointS = q.s;
  return car;
}

export function resetCarToCheckpoint(world, car) {
  const s = car.lastCheckpointS;
  placeCar(car, world.track, s, 0, 0);
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car.driftCharge = 0;
  car.drifting = false;
  world.shake = Math.max(world.shake, 0.35);
  spawnSparks(world, car.x, car.y, 9, '#ffd28a');
}

export function stepCar(world, car, controls, dt) {
  if (car.finished) return;
  const track = world.track;

  const steerAuthority = Math.min(1, Math.abs(car.vLong) / 90);
  const steerRate = CAR.steerRate * (controls.handbrake ? CAR.driftSteer : 1);
  const reverse = car.vLong < -2 ? -1 : 1;
  car.angle += controls.steer * steerRate * dt * steerAuthority * reverse;

  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const rx = -fy;
  const ry = fx;
  let vLong = car.vx * fx + car.vy * fy;
  let vLat = car.vx * rx + car.vy * ry;

  if (controls.throttle > 0 && controls.brake > 0) {
    vLong -= Math.sign(vLong || 1) * CAR.brake * dt;
  } else if (controls.throttle > 0) {
    vLong += CAR.accel * dt;
  } else if (controls.brake > 0) {
    if (vLong > 4) vLong -= CAR.brake * dt;
    else vLong -= CAR.reverseAccel * dt;
  } else {
    const roll = CAR.rolling * dt;
    if (Math.abs(vLong) <= roll) vLong = 0;
    else vLong -= Math.sign(vLong) * roll;
  }

  const grip = controls.handbrake ? CAR.driftGrip : CAR.grip;
  vLat *= Math.exp(-grip * dt);

  let boosting = false;
  if (controls.nitro && car.nitro > 0.4 && vLong > 8) {
    vLong += CAR.nitroAccel * dt;
    car.nitro = Math.max(0, car.nitro - CAR.nitroDrain * dt);
    boosting = true;
  } else if (!controls.nitro) {
    car.nitro = Math.min(CAR.nitroMax, car.nitro + CAR.nitroRegen * dt);
  }
  car.boosting = boosting;

  vLong *= Math.exp(-CAR.drag * dt);
  const top = CAR.maxSpeed + (boosting ? 48 : 0);
  vLong = Math.max(-CAR.reverseSpeed, Math.min(top, vLong));

  const slip = Math.abs(vLat);
  const drifting = car.speed > 75 && slip > 18 && controls.handbrake;
  car.drifting = drifting;
  if (drifting) {
    car.driftCharge = Math.min(1, car.driftCharge + dt * 0.62);
    car.dustTimer -= dt;
    if (car.dustTimer <= 0) {
      car.dustTimer = 0.035;
      emitDust(world, car, vLat);
      spawnSparks(world, car.x, car.y, 1, '#ffc66b');
    }
    if (world.marks.length > 700) world.marks.splice(0, 80);
    const rear = rearAxle(car);
    world.marks.push({
      x1: rear.x - fx * 12,
      y1: rear.y - fy * 12,
      x2: rear.x + fx * 4,
      y2: rear.y + fy * 4,
      width: 4 + Math.min(3, slip / 34),
      alpha: 0.42,
    });
  } else if (car.driftCharge > 0.18) {
    vLong += CAR.driftBoost * car.driftCharge;
    car.nitro = Math.min(CAR.nitroMax, car.nitro + 6 * car.driftCharge);
    spawnSparks(world, car.x, car.y, 12, '#6fe7dd');
    car.driftCharge = 0;
    car.drifting = false;
  }

  car.vx = fx * vLong + rx * vLat;
  car.vy = fy * vLong + ry * vLat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.vLong = vLong;
  car.vLat = vLat;
  car.speed = Math.hypot(car.vx, car.vy);

  const near = track.nearest(car.x, car.y);
  car.near = near;
  car.lat = near.offset;
  car.progress = (car.lap - 1) * track.length + near.s;

  const wall = track.halfWidth + 9;
  if (Math.abs(near.offset) > track.halfWidth - 2) {
    car.vx *= Math.exp(-1.1 * dt);
    car.vy *= Math.exp(-1.1 * dt);
    car.dustTimer -= dt;
    if (car.dustTimer <= 0) {
      car.dustTimer = 0.06;
      world.particles.push({
        x: car.x - fx * 12,
        y: car.y - fy * 12,
        vx: world.rng.range(-26, 26) - car.vx * 0.1,
        vy: world.rng.range(-26, 26) - car.vy * 0.1,
        life: 0.6,
        maxLife: 0.6,
        size: world.rng.range(7, 18),
        color: '#c49b7b',
        kind: 'dust',
      });
    }
  }
  if (Math.abs(near.offset) > wall) {
    const sign = Math.sign(near.offset);
    car.x -= near.nx * (near.offset - sign * wall);
    car.y -= near.ny * (near.offset - sign * wall);
    const normalSpeed = car.vx * near.nx + car.vy * near.ny;
    car.vx -= near.nx * normalSpeed * (1 + CAR.wallBounce);
    car.vy -= near.ny * normalSpeed * (1 + CAR.wallBounce);
    car.vx *= 0.8;
    car.vy *= 0.8;
    world.shake = Math.max(world.shake, Math.min(0.9, 0.18 + car.speed / 900));
    if (car.speed > 100) spawnSparks(world, car.x, car.y, 10, '#ffbd6a');
  }

  car.speed = Math.hypot(car.vx, car.vy);
}

export function collideCars(world) {
  const cars = world.cars;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = CAR.radius * 2;
      if (dist > min || dist < 0.001) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const push = (min - dist) * 0.5;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (relative < 0) {
        const impulse = -relative * 0.55;
        a.vx -= nx * impulse;
        a.vy -= ny * impulse;
        b.vx += nx * impulse;
        b.vy += ny * impulse;
      }
      world.shake = Math.max(world.shake, 0.22);
      spawnSparks(world, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5, 5, '#ffd28a');
    }
  }
}

export function rearAxle(car) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  return { x: car.x - fx * 13, y: car.y - fy * 13 };
}

function emitDust(world, car, vLat) {
  const rear = rearAxle(car);
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const side = Math.sign(vLat || 1);
  for (let i = 0; i < 2; i++) {
    world.particles.push({
      x: rear.x + world.rng.range(-6, 6),
      y: rear.y + world.rng.range(-6, 6),
      vx: -fx * world.rng.range(12, 38) + side * world.rng.range(3, 20),
      vy: -fy * world.rng.range(12, 38) + side * world.rng.range(3, 20),
      life: world.rng.range(0.35, 0.75),
      maxLife: 0.75,
      size: world.rng.range(5, 13),
      color: '#d2aa8d',
      kind: 'dust',
    });
  }
}

export function spawnSparks(world, x, y, count, color) {
  for (let i = 0; i < count; i++) {
    const angle = world.rng.range(0, Math.PI * 2);
    const speed = world.rng.range(40, 190);
    world.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: world.rng.range(0.16, 0.45),
      maxLife: 0.45,
      size: world.rng.range(1.5, 3.2),
      color,
      kind: 'spark',
    });
  }
}

export function updateParticles(world, dt) {
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const p = world.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      world.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - dt * 1.5;
    p.vy *= 1 - dt * 1.5;
  }
  if (world.particles.length > 400) world.particles.splice(0, world.particles.length - 400);
  for (let i = world.marks.length - 1; i >= 0; i--) {
    world.marks[i].alpha -= dt * 0.012;
    if (world.marks[i].alpha <= 0.015) world.marks.splice(i, 1);
  }
  for (let i = world.confetti.length - 1; i >= 0; i--) {
    const c = world.confetti[i];
    c.life += dt;
    c.y += c.vy * dt;
    c.x += Math.sin(c.life * 3 + c.phase) * 24 * dt;
    c.rot += c.spin * dt;
    if (c.y > 760) world.confetti.splice(i, 1);
  }
}

export function speedKmh(car) {
  return Math.round(car.speed * KMH);
}
