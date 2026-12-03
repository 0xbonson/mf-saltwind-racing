// Three rivals with different lines and nerves: pure-pursuit steering, braking
// for the corner ahead, a side-step to overtake, and the odd wobble under pressure.

import { CAR } from './config.js';

export function createAI(personality) {
  return {
    lane: personality.lane,
    nerve: personality.nerve,
    boostBias: personality.boostBias,
    mistake: 0,
    mistakeSide: 1,
    wobble: 0,
  };
}

function angleDiff(target, current) {
  return Math.atan2(Math.sin(target - current), Math.cos(target - current));
}

export function driveAI(world, car, dt) {
  const track = world.track;
  const near = track.nearest(car.x, car.y);
  const speed = car.speed;
  const look = 110 + speed * 0.55;
  const aheadS = near.s + look;
  const ahead = track.at(aheadS);
  const bend = track.at(near.s + look * 0.72);

  let lane = Math.sign(bend.curvature) * track.halfWidth * 0.22 + car.ai.lane;
  let targetSpeed = CAR.maxSpeed * (1 - Math.min(0.6, Math.abs(bend.curvature) * 150));
  const inCorner = Math.abs(bend.curvature) > 0.012;

  // Look for the nearest car in front and pick the roomier side.
  let traffic = null;
  let trafficGap = 190;
  for (const other of world.cars) {
    if (other === car) continue;
    const gap = track.forwardDistance(near.s, other.near ? other.near.s : 0);
    if (gap > 2 && gap < trafficGap) {
      traffic = other;
      trafficGap = gap;
    }
  }
  if (traffic && trafficGap < 175) {
    const side = (car.lat ?? near.offset) < (traffic.lat ?? 0) ? -1 : 1;
    lane += side * 26;
    targetSpeed = Math.max(targetSpeed, Math.min(CAR.maxSpeed, traffic.speed + 6));
  }

  // A rival under pressure can lift or wobble for a moment.
  car.ai.mistake -= dt;
  if (car.ai.mistake <= 0 && trafficGap < 130 && world.rng.chance(0.008 * (1.2 - car.ai.nerve))) {
    car.ai.mistake = world.rng.range(0.35, 0.9);
    car.ai.mistakeSide = world.rng.chance(0.5) ? -1 : 1;
  }
  if (car.ai.mistake > 0) {
    car.ai.mistake -= dt;
    car.ai.wobble = car.ai.mistakeSide * 18 * Math.sin((car.ai.mistake + 0.2) * 17);
    lane += car.ai.wobble;
    targetSpeed *= 0.94;
  } else {
    car.ai.wobble *= 0.9;
  }

  lane = Math.max(-track.halfWidth + 26, Math.min(track.halfWidth - 26, lane));
  const target = track.pointAt(aheadS, lane);
  const desired = Math.atan2(target.y - car.y, target.x - car.x);
  let steer = Math.max(-1, Math.min(1, angleDiff(desired, car.angle) * 1.9));

  let throttle = 0;
  let brake = 0;
  if (speed < targetSpeed - 4) throttle = 1;
  else if (speed > targetSpeed + 12) brake = 1;
  else throttle = 0.35;

  if (inCorner && speed > 260) brake = 1;

  // Nitro only where it can be used without arriving sideways.
  const straight = Math.abs(bend.curvature) < 0.007 && Math.abs(ahead.curvature) < 0.012;
  const nitro = straight && car.nitro > 22 && speed > 150 && car.ai.boostBias > 0.35;

  return {
    throttle,
    brake,
    steer,
    handbrake: inCorner && speed > 300 && Math.abs(bend.curvature) > 0.03 && car.ai.nerve > 0.75,
    nitro,
  };
}
