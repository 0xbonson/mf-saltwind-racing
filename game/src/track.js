// The circuit: a closed Catmull-Rom ribbon with arc-length lookups, a signed
// lateral offset for walls and checkpoints, and a minimap path. No canvas here.

import { CONTROL_POINTS, TRACK } from './config.js';

function curve(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    2 * p1 +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

function point(i) {
  const p = CONTROL_POINTS[(i + CONTROL_POINTS.length) % CONTROL_POINTS.length];
  return [p[0], p[1]];
}

export function createTrack() {
  const raw = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < n; i++) {
    const p0 = point(i - 1);
    const p1 = point(i);
    const p2 = point(i + 1);
    const p3 = point(i + 2);
    for (let k = 0; k < TRACK.samplesPerSegment; k++) {
      const t = k / TRACK.samplesPerSegment;
      raw.push({ x: curve(p0[0], p1[0], p2[0], p3[0], t), y: curve(p0[1], p1[1], p2[1], p3[1], t) });
    }
  }
  raw.push({ x: raw[0].x, y: raw[0].y });

  const points = [];
  let length = 0;
  for (let i = 0; i < raw.length; i++) {
    if (i > 0) length += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
    const a = raw[(i - 1 + raw.length - 1) % (raw.length - 1)];
    const b = raw[(i + 1) % (raw.length - 1)];
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    const mag = Math.hypot(tx, ty) || 1;
    tx /= mag;
    ty /= mag;
    points.push({ x: raw[i].x, y: raw[i].y, s: length, tx, ty, nx: -ty, ny: tx, curvature: 0 });
  }

  const fullLength = length;
  for (let i = 0; i < points.length; i++) {
    const prev = points[(i - 1 + points.length) % points.length];
    const next = points[(i + 1) % points.length];
    const before = Math.atan2(points[i].ty, points[i].tx) - Math.atan2(prev.ty, prev.tx);
    const after = Math.atan2(next.ty, next.tx) - Math.atan2(points[i].ty, points[i].tx);
    const wrapped = (v) => Math.atan2(Math.sin(v), Math.cos(v));
    const span = Math.max(1, (points[i].s - prev.s + fullLength) % fullLength + (next.s - points[i].s + fullLength) % fullLength);
    points[i].curvature = (wrapped(before) + wrapped(after)) / span;
  }

  function wrap(s) {
    return ((s % fullLength) + fullLength) % fullLength;
  }

  function at(s) {
    const p = wrap(s);
    let lo = 0;
    let hi = points.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (points[mid].s <= p) lo = mid;
      else hi = mid;
    }
    const a = points[lo];
    const b = points[Math.min(lo + 1, points.length - 1)];
    const span = Math.max(0.0001, b.s - a.s);
    const t = Math.max(0, Math.min(1, (p - a.s) / span));
    const tx = a.tx + (b.tx - a.tx) * t;
    const ty = a.ty + (b.ty - a.ty) * t;
    const mag = Math.hypot(tx, ty) || 1;
    const nx = -ty / mag;
    const ny = tx / mag;
    return {
      s: p,
      index: lo,
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      tx: tx / mag,
      ty: ty / mag,
      nx,
      ny,
      curvature: a.curvature + (b.curvature - a.curvature) * t,
    };
  }

  function pointAt(s, offset = 0) {
    const q = at(s);
    return { x: q.x + q.nx * offset, y: q.y + q.ny * offset, q };
  }

  function nearest(x, y) {
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const segLen2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / segLen2));
      const px = a.x + dx * t;
      const py = a.y + dy * t;
      const dist = (x - px) * (x - px) + (y - py) * (y - py);
      if (dist < bestDist) {
        const segLen = Math.sqrt(segLen2);
        const tx = dx / segLen;
        const ty = dy / segLen;
        bestDist = dist;
        best = {
          s: a.s + segLen * t,
          index: i,
          x: px,
          y: py,
          tx,
          ty,
          nx: -ty,
          ny: tx,
          offset: (x - px) * -ty + (y - py) * tx,
          distance: Math.sqrt(dist),
          curvature: a.curvature + (b.curvature - a.curvature) * t,
        };
      }
    }
    return best;
  }

  const checkpoints = Array.from({ length: TRACK.checkpoints }, (_, i) => (i * fullLength) / TRACK.checkpoints);

  return {
    points,
    length: fullLength,
    halfWidth: TRACK.halfWidth,
    checkpoints,
    at,
    pointAt,
    nearest,
    wrap,
    forwardDistance(from, to) {
      return wrap(to - from);
    },
    checkpointS(index) {
      return checkpoints[index % checkpoints.length];
    },
    /** A decimated centre line for the minimap, in world coordinates. */
    minimapPath(step = 7) {
      return points.filter((_, i) => i % step === 0);
    },
  };
}
