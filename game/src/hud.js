// The warm-neon coastal interface: race board, lap times, minimap, speedometer,
// nitro, title screen, countdown, pause and the finish classification.

import { FONT, MONO, PALETTE, VIEW, KMH, CAR, LAPS } from './config.js';
import { speedKmh } from './car.js';

export function fmtTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.--';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const hundredths = Math.floor((seconds % 1) * 100);
  return `${mins}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, accent = PALETTE.neon) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = PALETTE.panel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.fillRect(x + 1, y + 1, 4, h - 2);
  ctx.restore();
}

function label(ctx, text, x, y, color = PALETTE.muted, size = 12, spacing = 1.8) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textBaseline = 'top';
  spacedText(ctx, text, x, y, spacing);
  ctx.restore();
}

function spacedText(ctx, text, x, y, spacing = 1.5) {
  let cursor = x;
  for (const ch of text) {
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + spacing;
  }
}

function bar(ctx, x, y, w, h, amount, color, back = 'rgba(0,0,0,0.38)') {
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = back;
  ctx.fill();
  const fill = Math.max(0, Math.min(1, amount)) * w;
  if (fill > 2) {
    roundRect(ctx, x, y, fill, h, h / 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

export function drawHUD(ctx, world) {
  const car = world.player;
  const race = world.race;
  const lap = Math.min(car.lap, LAPS);
  const kmh = speedKmh(car);

  // Race board.
  panel(ctx, 26, 22, 310, 120, PALETTE.cyan);
  label(ctx, 'SALTWIND / NIGHT RUN', 42, 36, PALETTE.muted, 10, 1.6);
  label(ctx, 'LAP', 42, 58, PALETTE.muted, 12);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 38px ${MONO}`;
  ctx.textBaseline = 'top';
  ctx.fillText(`${lap}/${LAPS}`, 42, 74);
  ctx.strokeStyle = 'rgba(255,244,223,0.16)';
  ctx.beginPath();
  ctx.moveTo(152, 60);
  ctx.lineTo(152, 128);
  ctx.stroke();
  label(ctx, 'POSITION', 168, 58, PALETTE.muted, 12);
  ctx.fillStyle = race.position === 1 ? PALETTE.gold : PALETTE.text;
  ctx.font = `800 38px ${MONO}`;
  ctx.fillText(`${race.position}/4`, 168, 74);
  label(ctx, `LAP ${fmtTime(car.lastLapTime)}`, 42, 118, PALETTE.muted, 11, 0.8);
  label(ctx, `BEST ${fmtTime(car.bestLapTime)}`, 188, 118, race.position === 1 ? PALETTE.gold : PALETTE.muted, 11, 0.8);

  drawPositionBoard(ctx, world);

  // Minimap, bottom left.
  drawMinimap(ctx, world, 26, 548, 232, 150);

  // Speed and nitro, bottom right.
  drawSpeedometer(ctx, car, 956, 526, 298, 172);

  if (race.messageTime > 0 && race.message) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, race.messageTime * 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 30px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.shadowColor = PALETTE.cyan;
    ctx.shadowBlur = 18;
    ctx.fillText(race.message, VIEW.width / 2, 178);
    ctx.restore();
  }
}

function drawPositionBoard(ctx, world) {
  panel(ctx, 1002, 22, 252, 120, PALETTE.neon);
  label(ctx, 'THE FIELD', 1018, 35, PALETTE.muted, 10, 1.7);
  const order = [...world.cars].sort((a, b) => a.place - b.place);
  order.forEach((car, i) => {
    const y = 54 + i * 21;
    ctx.save();
    ctx.fillStyle = car.isPlayer ? 'rgba(111,231,221,0.12)' : 'rgba(255,255,255,0.03)';
    ctx.fillRect(1014, y - 2, 226, 18);
    ctx.fillStyle = car.color;
    ctx.fillRect(1018, y + 2, 4, 10);
    ctx.fillStyle = car.finished ? PALETTE.gold : PALETTE.text;
    ctx.font = `700 11px ${MONO}`;
    ctx.textBaseline = 'top';
    ctx.fillText(String(car.place), 1030, y + 1);
    ctx.font = `700 11px ${FONT}`;
    ctx.fillStyle = car.isPlayer ? PALETTE.cyan : PALETTE.text;
    ctx.fillText(car.name, 1050, y + 1);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `10px ${MONO}`;
    ctx.fillText(car.finished ? 'FIN' : `${Math.round(car.speed * KMH)} km/h`, 1236, y + 2);
    ctx.restore();
  });
}

function drawMinimap(ctx, world, x, y, w, h) {
  panel(ctx, x, y, w, h, PALETTE.amber);
  label(ctx, 'COASTAL CIRCUIT', x + 16, y + 12, PALETTE.muted, 10, 1.8);
  const path = world.track.minimapPath(6);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of path) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const pad = 18;
  const sx = (w - pad * 2) / (maxX - minX);
  const sy = (h - pad * 2 - 12) / (maxY - minY);
  const scale = Math.min(sx, sy);
  const ox = x + (w - (maxX - minX) * scale) / 2;
  const oy = y + 30 + (h - 42 - (maxY - minY) * scale) / 2;
  const map = (p) => ({ x: ox + (p.x - minX) * scale, y: oy + (p.y - minY) * scale });

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  path.forEach((p, i) => {
    const q = map(p);
    if (i === 0) ctx.moveTo(q.x, q.y);
    else ctx.lineTo(q.x, q.y);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(247,219,160,0.16)';
  ctx.lineWidth = 11;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(247,219,160,0.58)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const start = map(world.track.pointAt(0, 0));
  ctx.strokeStyle = PALETTE.curbCream;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(start.x - 5, start.y);
  ctx.lineTo(start.x + 5, start.y);
  ctx.stroke();

  for (const car of [...world.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0))) {
    const p = map(car);
    ctx.beginPath();
    ctx.arc(p.x, p.y, car.isPlayer ? 4.4 : 3, 0, Math.PI * 2);
    ctx.fillStyle = car.color;
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = 'rgba(111,231,221,0.5)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawSpeedometer(ctx, car, x, y, w, h) {
  panel(ctx, x, y, w, h, PALETTE.coral);
  const cx = x + 128;
  const cy = y + 94;
  const radius = 68;
  const start = Math.PI * 0.78;
  const end = Math.PI * 2.22;
  const max = 300;
  const value = Math.min(max, speedKmh(car));
  const amount = value / max;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,244,223,0.12)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, start, end);
  ctx.stroke();
  const gradient = ctx.createLinearGradient(cx - radius, cy, cx + radius, cy);
  gradient.addColorStop(0, PALETTE.cyan);
  gradient.addColorStop(0.55, PALETTE.amber);
  gradient.addColorStop(1, PALETTE.coral);
  ctx.strokeStyle = gradient;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, start, start + (end - start) * amount);
  ctx.stroke();

  for (let i = 0; i <= 10; i++) {
    const a = start + ((end - start) * i) / 10;
    ctx.strokeStyle = i / 10 <= amount ? 'rgba(255,244,223,0.7)' : 'rgba(255,244,223,0.2)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (radius - 15), cy + Math.sin(a) * (radius - 15));
    ctx.lineTo(cx + Math.cos(a) * (radius - 8), cy + Math.sin(a) * (radius - 8));
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 43px ${MONO}`;
  ctx.fillText(String(value), cx, cy - 2);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 11px ${FONT}`;
  ctx.fillText('KM/H', cx, cy + 29);

  label(ctx, 'NITRO', x + 20, y + 122, PALETTE.muted, 10, 1.6);
  bar(ctx, x + 20, y + 140, w - 40, 9, car.nitro / CAR.nitroMax, car.boosting ? PALETTE.cyan : PALETTE.amber);
  const drift = Math.min(1, car.driftCharge);
  ctx.fillStyle = drift > 0.18 ? PALETTE.cyan : PALETTE.dim;
  ctx.font = `700 10px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(drift > 0.18 ? 'DRIFT BOOST READY' : 'SHIFT / NITRO', x + w - 20, y + 122);
  if (drift > 0.02) {
    ctx.fillStyle = 'rgba(111,231,221,0.5)';
    ctx.fillRect(x + 20, y + 153, (w - 40) * drift, 3);
  }
  ctx.restore();
}

export function drawCountdown(ctx, world) {
  const race = world.race;
  let text = '';
  if (race.phase === 'countdown') text = String(Math.max(1, Math.ceil(race.countdown)));
  else if (race.phase === 'racing' && race.raceTime < 0.85) text = 'GO';
  if (!text) return;
  const go = text === 'GO';
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${go ? 96 : 112}px ${FONT}`;
  ctx.fillStyle = go ? PALETTE.cyan : PALETTE.text;
  ctx.shadowColor = go ? PALETTE.cyan : PALETTE.amber;
  ctx.shadowBlur = 35;
  ctx.fillText(text, VIEW.width / 2, 300);
  ctx.shadowBlur = 0;
  ctx.font = `700 13px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  spacedText(ctx, go ? 'SALTWIND' : 'HOLD THE LINE', VIEW.width / 2 - (go ? 34 : 52), 365, 3);
  ctx.restore();
}

export function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,8,20,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 62px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('PAUSED', VIEW.width / 2, 300);
  ctx.font = `600 15px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('P to resume  ·  R to reset to the last checkpoint  ·  M to mute', VIEW.width / 2, 352);
  ctx.restore();
}

export function drawTitle(ctx, world) {
  ctx.save();
  const veil = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  veil.addColorStop(0, 'rgba(6,7,20,0.62)');
  veil.addColorStop(0.55, 'rgba(10,8,24,0.32)');
  veil.addColorStop(1, 'rgba(12,8,22,0.72)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 104px ${FONT}`;
  const grad = ctx.createLinearGradient(320, 0, 960, 0);
  grad.addColorStop(0, PALETTE.cyan);
  grad.addColorStop(0.55, PALETTE.white);
  grad.addColorStop(1, PALETTE.neon);
  ctx.fillStyle = grad;
  ctx.shadowColor = 'rgba(111,231,221,0.5)';
  ctx.shadowBlur = 36;
  spacedTextCentered(ctx, 'SALTWIND', 0, 250, 9);
  ctx.shadowBlur = 0;

  ctx.font = `700 18px ${FONT}`;
  ctx.fillStyle = PALETTE.amber;
  spacedTextCentered(ctx, 'THE NIGHT RUN', 0, 322, 6);

  ctx.strokeStyle = 'rgba(255,244,223,0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(430, 352);
  ctx.lineTo(850, 352);
  ctx.stroke();

  ctx.font = `600 16px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('Four salt-stained buggies. Three laps. One lighthouse.', VIEW.width / 2, 384);

  const controls = [
    ['W / UP', 'accelerate'],
    ['S / DOWN', 'brake · reverse'],
    ['A D / ← →', 'steer'],
    ['SPACE', 'handbrake · drift'],
    ['SHIFT', 'nitro'],
    ['R / P / M', 'reset · pause · mute'],
  ];
  const left = 360;
  controls.forEach(([key, action], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = left + col * 190;
    const y = 438 + row * 48;
    ctx.textAlign = 'left';
    ctx.font = `800 14px ${MONO}`;
    ctx.fillStyle = PALETTE.cyan;
    ctx.fillText(key, x, y);
    ctx.font = `500 13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(action, x, y + 19);
  });

  ctx.textAlign = 'center';
  const pulse = 0.62 + 0.38 * Math.sin(world.time * 3.2);
  ctx.font = `800 22px ${FONT}`;
  ctx.fillStyle = PALETTE.white;
  ctx.globalAlpha = pulse;
  spacedTextCentered(ctx, 'PRESS ENTER TO RACE', 0, 574, 4);
  ctx.globalAlpha = 1;
  ctx.font = `600 12px ${FONT}`;
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText('Best line: brake before the dunes, drift the chicane, trust the lighthouse.', VIEW.width / 2, 610);

  ctx.fillStyle = 'rgba(255,244,223,0.12)';
  ctx.fillRect(0, VIEW.height - 42, VIEW.width, 1);
  ctx.font = `600 11px ${FONT}`;
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText('SALTWIND · an original coastal night race', VIEW.width / 2, VIEW.height - 20);
  ctx.restore();
}

function spacedTextCentered(ctx, text, _x, y, spacing) {
  let width = 0;
  for (const ch of text) width += ctx.measureText(ch).width + spacing;
  width -= spacing;
  let cursor = (VIEW.width - width) / 2;
  for (const ch of text) {
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + spacing;
  }
}

export function drawResults(ctx, world) {
  const player = world.player;
  const results = world.race.results;
  const place = world.race.position;
  const podium = place === 1 ? PALETTE.gold : place === 2 ? PALETTE.silver : PALETTE.bronze;

  ctx.save();
  const veil = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  veil.addColorStop(0, 'rgba(6,7,20,0.7)');
  veil.addColorStop(0.5, 'rgba(8,7,20,0.38)');
  veil.addColorStop(1, 'rgba(8,7,20,0.55)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  const x = 226;
  const y = 54;
  const w = 828;
  const h = 404;
  panel(ctx, x, y, w, h, podium);
  ctx.strokeStyle = podium;
  ctx.globalAlpha = 0.4;
  roundRect(ctx, x + 8, y + 8, w - 16, h - 16, 5);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  label(ctx, 'RACE COMPLETE', x + 32, y + 28, paletteForPlace(place), 13, 3);
  ctx.font = `800 20px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('SALTWIND NIGHT RUN', x + 32, y + 50);

  ctx.font = `900 104px ${FONT}`;
  ctx.fillStyle = podium;
  ctx.shadowColor = podium;
  ctx.shadowBlur = 28;
  ctx.fillText(`P${place}`, x + 34, y + 82);
  ctx.shadowBlur = 0;

  label(ctx, 'TOTAL TIME', x + 36, y + 198, PALETTE.muted, 11, 2);
  ctx.font = `800 27px ${MONO}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(fmtTime(player.totalTime), x + 34, y + 216);
  label(ctx, 'BEST LAP', x + 36, y + 258, PALETTE.muted, 11, 2);
  ctx.font = `800 21px ${MONO}`;
  ctx.fillStyle = PALETTE.amber;
  ctx.fillText(fmtTime(player.bestLapTime), x + 34, y + 276);

  ctx.strokeStyle = 'rgba(255,244,223,0.16)';
  ctx.beginPath();
  ctx.moveTo(x + 278, y + 82);
  ctx.lineTo(x + 278, y + 326);
  ctx.stroke();

  label(ctx, 'CLASSIFICATION', x + 306, y + 82, PALETTE.muted, 11, 2);
  const rows = results.length
    ? results
    : [
        { place: 1, name: 'MIRAGE', color: PALETTE.coral, total: 102.8, best: 33.1 },
        { place: 2, name: 'SALTWIND', color: PALETTE.cyan, total: 103.4, best: 32.9, player: true },
      ];
  rows.forEach((row, i) => {
    const ry = y + 110 + i * 44;
    const rowColor = row.place === 1 ? PALETTE.gold : row.place === 2 ? PALETTE.silver : PALETTE.bronze;
    ctx.fillStyle = row.player ? 'rgba(111,231,221,0.11)' : 'rgba(255,255,255,0.035)';
    roundRect(ctx, x + 300, ry - 4, 492, 36, 4);
    ctx.fill();
    if (row.player) {
      ctx.strokeStyle = 'rgba(111,231,221,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.fillStyle = rowColor;
    ctx.font = `800 14px ${MONO}`;
    ctx.fillText(String(row.place), x + 314, ry + 7);
    ctx.fillStyle = row.color;
    ctx.fillRect(x + 338, ry + 6, 4, 14);
    ctx.fillStyle = row.player ? PALETTE.cyan : PALETTE.text;
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText(row.name, x + 352, ry + 7);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 14px ${MONO}`;
    ctx.fillText(fmtTime(row.total), x + 774, ry + 7);
    ctx.textAlign = 'left';
  });

  ctx.textAlign = 'center';
  const pulse = 0.62 + 0.38 * Math.sin(world.time * 3.4);
  ctx.globalAlpha = pulse;
  ctx.font = `800 19px ${FONT}`;
  ctx.fillStyle = PALETTE.white;
  spacedTextCentered(ctx, 'PRESS ENTER TO RACE AGAIN', 0, y + h - 42, 3);
  ctx.globalAlpha = 1;
  ctx.restore();
}

function paletteForPlace(place) {
  return place === 1 ? PALETTE.gold : place === 2 ? PALETTE.silver : PALETTE.bronze;
}
