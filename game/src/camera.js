// The chase camera: sits ahead of the buggy, rotates with its nose, pulls back
// with speed and carries the shake from boosts, drifts and contact.

import { CAR } from './config.js';

export function createCamera() {
  return { x: 0, y: 0, angle: 0, zoom: 0.92, look: 120, shake: 0, shakeTime: 0 };
}

function lerpAngle(a, b, t) {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
}

export function updateCamera(world, dt) {
  const cam = world.camera;
  const car = world.player;
  const speed = car.speed;
  const speedT = Math.min(1, speed / CAR.maxSpeed);
  const look = 92 + speedT * 118;
  const targetX = car.x + Math.cos(car.angle) * look;
  const targetY = car.y + Math.sin(car.angle) * look;
  const ease = 1 - Math.exp(-5.5 * dt);
  cam.x += (targetX - cam.x) * ease;
  cam.y += (targetY - cam.y) * ease;
  cam.angle = lerpAngle(cam.angle, car.angle + Math.max(-0.07, Math.min(0.07, car.vLat / 1100)), 1 - Math.exp(-5 * dt));
  const targetZoom = 0.94 - speedT * 0.16;
  cam.zoom += (targetZoom - cam.zoom) * (1 - Math.exp(-3 * dt));
  cam.look = look;
  cam.shake = Math.max(0, cam.shake - dt * 1.8);
  world.shake = Math.max(0, world.shake - dt * 2.2);
  cam.shake = Math.max(cam.shake, world.shake);
  cam.shakeTime += dt;
}

/** Put the camera on a chosen point of the circuit, facing its tangent, for a shot. */
export function placeCamera(world, s, look = 120, zoom = 0.9) {
  const cam = world.camera;
  const p = world.track.pointAt(s, 0);
  const q = p.q;
  cam.x = p.x + q.tx * look;
  cam.y = p.y + q.ty * look;
  cam.angle = Math.atan2(q.ty, q.tx);
  cam.zoom = zoom;
  cam.look = look;
  cam.shake = 0;
  cam.shakeTime = 0;
  world.shake = 0;
}
