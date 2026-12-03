// Everything the camera sees: dusk sky, salt flats, sea, the ribbon, the coast,
// buggies, dust, sparks, the lighthouse sweep, speed lines and the finish confetti.

import { VIEW, PALETTE, CAR, LIGHTHOUSE, FONT } from './config.js';
import { createRng } from './rng.js';
import { drawHUD, drawTitle, drawResults, drawCountdown, drawPaused, roundRect } from './hud.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  const stars = Array.from({ length: 90 }, (_, i) => ({
    x: (i * 197.3 + 41) % VIEW.width,
    y: (i * i * 17.7 + 30) % 330,
    r: 0.5 + ((i * 7) % 10) / 10,
    a: 0.15 + ((i * 13) % 10) / 22,
  }));

  function draw(world) {
    const cam = world.camera;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    drawSky(world);

    const shakeX = Math.sin(world.time * 57) * cam.shake * 13;
    const shakeY = Math.cos(world.time * 71) * cam.shake * 9;
    ctx.save();
    ctx.translate(VIEW.width / 2 + shakeX, VIEW.height / 2 + shakeY);
    ctx.rotate(-cam.angle - Math.PI / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    drawTerrain(world);
    drawSea(world);
    drawTrack(world);
    drawLighthouse(world);
    drawLighthouseBeam(world);
    drawScenery(world);
    drawStartGantry(world);
    drawSkidMarks(world);
    drawTrails(world);
    drawParticles(world, 'dust');
    drawCars(world);
    drawParticles(world, 'spark');

    ctx.restore();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;

    drawSpeedLines(world);
    if (world.race.phase === 'title') {
      drawTitle(ctx, world);
    } else {
 if (world.race.phase === 'finished') drawConfetti(world);
      drawHUD(ctx, world);
      if (world.race.phase === 'finished') {
        drawResults(ctx, world);
      }
      drawCountdown(ctx, world);
      if (world.race.phase === 'paused') drawPaused(ctx);
    }
  }

  function drawSky(world) {
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.42, PALETTE.skyMid);
    sky.addColorStop(0.72, '#5a304d');
    sky.addColorStop(1, '#27192e');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    const glow = ctx.createRadialGradient(1040, 190, 10, 1040, 190, 520);
    glow.addColorStop(0, 'rgba(255,188,118,0.45)');
    glow.addColorStop(0.35, 'rgba(255,137,110,0.16)');
    glow.addColorStop(1, 'rgba(255,137,110,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    ctx.save();
    for (const star of stars) {
      ctx.globalAlpha = star.a * (0.65 + 0.35 * Math.sin(world.time * 0.8 + star.x));
      ctx.fillStyle = '#fff0d0';
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(1042, 196, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.08;
    ctx.beginPath();
    ctx.arc(1042, 196, 70, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTerrain(world) {
    ctx.save();
    ctx.fillStyle = 'rgba(74, 45, 53, 0.52)';
    ctx.fillRect(-1800, -1200, 3600, 2500);

    const dunes = [
      [-1120, -180, 420, 130, -0.3], [-760, 560, 500, 160, 0.1], [240, 690, 620, 180, -0.2],
      [980, 380, 500, 140, 0.2], [1330, -160, 460, 150, -0.25], [-280, -900, 540, 160, 0.16],
      [540, -960, 380, 120, 0.3], [-1300, 380, 360, 110, -0.1], [1250, -850, 380, 120, 0.1],
    ];
    for (const [x, y, rx, ry, rot] of dunes) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      const grad = ctx.createRadialGradient(-rx * 0.2, -ry * 0.4, 10, 0, 0, rx);
      grad.addColorStop(0, 'rgba(150,93,76,0.25)');
      grad.addColorStop(0.7, 'rgba(91,55,62,0.22)');
      grad.addColorStop(1, 'rgba(91,55,62,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < 26; i++) {
      const x = ((i * 431) % 3000) - 1500;
      const y = ((i * 277) % 1900) - 1000;
      ctx.globalAlpha = 0.12 + (i % 4) * 0.03;
      ctx.fillStyle = i % 3 === 0 ? '#d0b09e' : '#8d6b61';
      ctx.beginPath();
      ctx.ellipse(x, y, 24 + (i % 5) * 17, 5 + (i % 3) * 4, (i * 0.7) % 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSea(world) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-1800, -1500);
    ctx.lineTo(1800, -1500);
    ctx.lineTo(1800, -620);
    ctx.bezierCurveTo(1380, -560, 1050, -660, 760, -610);
    ctx.bezierCurveTo(450, -555, 180, -640, -120, -610);
    ctx.bezierCurveTo(-480, -575, -900, -660, -1300, -600);
    ctx.lineTo(-1800, -620);
    ctx.closePath();
    const sea = ctx.createLinearGradient(0, -1450, 0, -560);
    sea.addColorStop(0, PALETTE.seaDeep);
    sea.addColorStop(0.65, PALETTE.sea);
    sea.addColorStop(1, '#173b48');
    ctx.fillStyle = sea;
    ctx.fill();

    ctx.clip();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 24; i++) {
      const y = -1370 + i * 31;
      const alpha = 0.045 + (i % 5) * 0.012;
      ctx.strokeStyle = `rgba(110,198,199,${alpha})`;
      ctx.lineWidth = 1 + (i % 3);
      ctx.beginPath();
      for (let x = -1600; x <= 1700; x += 36) {
        const yy = y + Math.sin(x * 0.012 + world.time * 0.9 + i) * 5;
        if (x === -1600) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(243,213,184,0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-1800, -620);
    ctx.bezierCurveTo(-1300, -600, -900, -660, -480, -575);
    ctx.bezierCurveTo(180, -640, 450, -555, 760, -610);
    ctx.bezierCurveTo(1050, -660, 1380, -560, 1800, -620);
    ctx.stroke();
    ctx.restore();
  }

  function ribbonPoint(p, offset) {
    return { x: p.x + p.nx * offset, y: p.y + p.ny * offset };
  }

  function drawTrack(world) {
    const track = world.track;
    const pts = track.points;
    const hw = track.halfWidth;

    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const x = p.x + p.nx * (hw + 8);
      const y = p.y + p.ny * (hw + 8);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      ctx.lineTo(p.x - p.nx * (hw + 8), p.y - p.ny * (hw + 8));
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(7, 7, 16, 0.55)';
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const x = p.x + p.nx * hw;
      const y = p.y + p.ny * hw;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      ctx.lineTo(p.x - p.nx * hw, p.y - p.ny * hw);
    }
    ctx.closePath();
    ctx.fillStyle = PALETTE.asphalt;
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,7,14,0.75)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // A soft centre sheen and the dashed racing line.
    ctx.strokeStyle = 'rgba(255, 244, 223, 0.05)';
    ctx.lineWidth = hw * 0.7;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const p = pts[i];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    for (let s = 0; s < track.length; s += 30) {
      const a = track.at(s);
      const b = track.at(s + 16);
      ctx.strokeStyle = PALETTE.centre;
      ctx.globalAlpha = 0.58;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Curbs: alternating cream and coral tabs on both edges.
    const step = 22;
    for (let s = 0; s < track.length; s += step) {
      const a = track.at(s);
      const b = track.at(s + step + 0.5);
      const color = Math.floor(s / step) % 2 === 0 ? PALETTE.curbCream : PALETTE.curbRed;
      for (const side of [-1, 1]) {
        const inner = side * (hw - 3);
        const outer = side * (hw + 8);
        const p0 = ribbonPoint(a, inner);
        const p1 = ribbonPoint(a, outer);
        const p2 = ribbonPoint(b, outer);
        const p3 = ribbonPoint(b, inner);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.88;
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Barriers and their posts.
    for (const side of [-1, 1]) {
      ctx.strokeStyle = 'rgba(8,7,16,0.9)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        const p = pts[i];
        const x = p.x + p.nx * side * (hw + 17);
        const y = p.y + p.ny * side * (hw + 17);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.strokeStyle = side === -1 ? PALETTE.amber : PALETTE.coral;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
      for (let s = 0; s < track.length; s += 58) {
        const p = track.at(s);
        const x = p.x + p.nx * side * (hw + 17);
        const y = p.y + p.ny * side * (hw + 17);
        ctx.fillStyle = PALETTE.barrierLight;
        ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
      }
    }

    drawStartLine(world);
  }

  function drawStartLine(world) {
    const track = world.track;
    const p = track.pointAt(0, 0);
    const angle = Math.atan2(p.q.ty, p.q.tx);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);
    const hw = track.halfWidth;
    const cell = 10;
    const cols = Math.ceil((hw * 2) / cell);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < cols; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#f7ebd0' : '#15131e';
        ctx.fillRect(-hw + col * cell, -cell + row * cell, cell, cell);
      }
    }
    ctx.restore();
  }

  function drawStartGantry(world) {
    const track = world.track;
    const p = track.pointAt(0, 0);
    const angle = Math.atan2(p.q.ty, p.q.tx);
    const hw = track.halfWidth;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);

    ctx.fillStyle = 'rgba(8,7,16,0.86)';
    ctx.fillRect(-8, -hw - 38, 16, 16);
    ctx.fillRect(-8, hw + 22, 16, 16);
    ctx.fillStyle = PALETTE.cyan;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(-8, -hw - 38, 3, 16);
    ctx.fillRect(-8, hw + 22, 3, 16);
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#14121d';
    ctx.fillRect(-13, -hw - 32, 26, hw * 2 + 64);
    ctx.strokeStyle = '#3f3b52';
    ctx.lineWidth = 2;
    ctx.strokeRect(-13, -hw - 32, 26, hw * 2 + 64);

    const cell = 9;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < Math.ceil((hw * 2 + 54) / cell); col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#f4dfb9' : '#171420';
        ctx.fillRect(-9 + (row % 2) * cell, -hw - 28 + col * cell, cell, cell);
      }
    }

    ctx.save();
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = PALETTE.cyan;
    ctx.font = `800 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = PALETTE.cyan;
    ctx.shadowBlur = 10;
    ctx.fillText('SALTWIND', 0, 0);
    ctx.restore();

    // The checkered flag on the outside of the line.
    ctx.save();
    ctx.translate(hw + 44, 0);
    ctx.strokeStyle = '#1a1721';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, -46);
    ctx.stroke();
    const wave = Math.sin(world.time * 2.4) * 3;
    const flagW = 34;
    const flagH = 22;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 5; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#fff4df' : '#18151f';
        const x = 1 + c * (flagW / 5);
        const y = -46 + r * (flagH / 3) + Math.sin(c * 0.7 + world.time * 3) * wave * 0.35;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + flagW / 5, y + 1);
        ctx.lineTo(x + flagW / 5, y + flagH / 3 + 1);
        ctx.lineTo(x, y + flagH / 3);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.restore();
  }

  function drawLighthouse(world) {
    const x = LIGHTHOUSE.x;
    const y = LIGHTHOUSE.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(16, 18, 34, 18, 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2b2532';
    ctx.beginPath();
    ctx.moveTo(-22, 28);
    ctx.lineTo(22, 28);
    ctx.lineTo(12, -66);
    ctx.lineTo(-12, -66);
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#e7c9a2' : '#bc4d51';
      const y0 = 18 - i * 21;
      ctx.beginPath();
      ctx.moveTo(-19 + i * 3, y0);
      ctx.lineTo(19 - i * 3, y0);
      ctx.lineTo(17 - i * 3, y0 - 12);
      ctx.lineTo(-17 + i * 3, y0 - 12);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#17141d';
    ctx.fillRect(-17, -72, 34, 7);
    ctx.fillStyle = '#ffe4a4';
    ctx.shadowColor = '#ffd58a';
    ctx.shadowBlur = 26;
    ctx.beginPath();
    ctx.arc(0, -67, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#4b3644';
    ctx.beginPath();
    ctx.moveTo(-14, -72);
    ctx.lineTo(0, -88);
    ctx.lineTo(14, -72);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawLighthouseBeam(world) {
    const source = LIGHTHOUSE;
    const base = Math.atan2(-540 - source.y, 450 - source.x);
    const angle = world.beamAngle ?? (base + Math.sin(world.time * 0.31) * 0.38);
    const half = LIGHTHOUSE.beamWidth * 0.5;
    const end = LIGHTHOUSE.beamLength;
    const p1 = { x: source.x + Math.cos(angle - half) * end, y: source.y + Math.sin(angle - half) * end };
    const p2 = { x: source.x + Math.cos(angle + half) * end, y: source.y + Math.sin(angle + half) * end };
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const grad = ctx.createLinearGradient(source.x, source.y, source.x + Math.cos(angle) * end, source.y + Math.sin(angle) * end);
    grad.addColorStop(0, 'rgba(255,239,190,0.28)');
    grad.addColorStop(0.32, 'rgba(255,214,140,0.11)');
    grad.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(source.x, source.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,236,185,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(source.x, source.y);
    ctx.lineTo(source.x + Math.cos(angle) * end, source.y + Math.sin(angle) * end);
    ctx.stroke();
    ctx.restore();
  }

  function drawScenery(world) {
    // Palms alternate sides of the circuit.
    const track = world.track;
    const pal = createRng(71);
    const spots = [];
    for (let i = 0; i < 18; i++) {
      const s = (i / 18) * track.length + 34;
      const side = i % 2 === 0 ? -1 : 1;
      spots.push({ s, off: side * (track.halfWidth + 44 + pal.range(0, 26)), size: pal.range(16, 30) });
    }
    for (const spot of spots) {
      const p = track.pointAt(spot.s, spot.off);
      drawPalm(p.x, p.y, spot.size, spot.s);
    }

    // A little string of bulbs along the start straight.
    ctx.save();
    ctx.lineWidth = 1;
    for (let s = -110; s < 250; s += 34) {
      const a = track.pointAt(s, -track.halfWidth - 28);
      const b = track.pointAt(s + 34, -track.halfWidth - 28);
      ctx.strokeStyle = 'rgba(33,28,39,0.85)';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + 7, b.x, b.y);
      ctx.stroke();
      ctx.fillStyle = '#ffd07d';
      ctx.shadowColor = '#ffbb66';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(b.x, b.y + 5, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  function drawPalm(x, y, size, seed) {
    ctx.save();
    ctx.translate(x, y);
    const lean = Math.sin(seed) * 0.25;
    ctx.strokeStyle = 'rgba(13,10,20,0.9)';
    ctx.lineWidth = Math.max(2, size * 0.13);
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.quadraticCurveTo(size * 0.12, -size * 0.5, lean * size, -size);
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(lean * size, -size);
      ctx.quadraticCurveTo(
        lean * size + Math.cos(a) * size * 0.5,
        -size + Math.sin(a) * size * 0.26,
        lean * size + Math.cos(a) * size * 0.95,
        -size + Math.sin(a) * size * 0.45,
      );
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(12,9,19,0.95)' : 'rgba(25,16,28,0.9)';
      ctx.lineWidth = Math.max(1.5, size * 0.07);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSkidMarks(world) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const mark of world.marks) {
      ctx.globalAlpha = Math.max(0, mark.alpha);
      ctx.strokeStyle = '#0e0c12';
      ctx.lineWidth = mark.width;
      ctx.beginPath();
      ctx.moveTo(mark.x1, mark.y1);
      ctx.lineTo(mark.x2, mark.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTrails(world) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const car of world.cars) {
      if (car.speed < 70) continue;
      const fx = Math.cos(car.angle);
      const fy = Math.sin(car.angle);
      ctx.strokeStyle = `${car.color}33`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const off = (i - 1) * 5;
        ctx.beginPath();
        ctx.moveTo(car.x - fx * 30 - fy * off, car.y - fy * 30 + fx * off);
        ctx.lineTo(car.x - fx * (44 + i * 12) - fy * off, car.y - fy * (44 + i * 12) + fx * off);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawParticles(world, kind) {
    ctx.save();
    for (const p of world.particles) {
      if (p.kind !== kind) continue;
      const a = Math.max(0, p.life / p.maxLife);
      if (kind === 'dust') {
        ctx.globalAlpha = a * 0.32;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.4 - a * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawCars(world) {
    for (const car of [...world.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0))) {
      drawCar(world, car);
    }
  }

  function drawCar(world, car) {
    const index = world.cars.indexOf(car);
    const number = ['7', '3', '9', '4'][index] ?? '1';
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);

    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(4, 7, CAR.length * 0.56, CAR.width * 0.62, 0.15, 0, Math.PI * 2);
    ctx.fill();

    // Wheels.
    ctx.fillStyle = '#0c0b12';
    for (const wx of [-13, 13]) {
      for (const wy of [-12, 12]) {
        roundRect(ctx, wx - 5, wy - 3, 10, 6, 2);
        ctx.fill();
      }
    }

    // Body.
    const grad = ctx.createLinearGradient(-CAR.length / 2, 0, CAR.length / 2, 0);
    grad.addColorStop(0, car.color);
    grad.addColorStop(0.6, car.accent);
    grad.addColorStop(1, car.color);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(23, -8);
    ctx.lineTo(17, -13);
    ctx.lineTo(-17, -12);
    ctx.lineTo(-23, -7);
    ctx.lineTo(-23, 7);
    ctx.lineTo(-17, 12);
    ctx.lineTo(17, 13);
    ctx.lineTo(23, 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,7,14,0.8)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Cockpit, nose stripe and lights.
    ctx.fillStyle = 'rgba(12,12,22,0.85)';
    roundRect(ctx, -5, -6, 16, 12, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(174,240,255,0.65)';
    ctx.fillRect(9, -5, 4, 10);
    ctx.fillStyle = car.accent;
    ctx.globalAlpha = 0.7;
    ctx.fillRect(-18, -1.5, 32, 3);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffe6a6';
    ctx.shadowColor = '#ffd37a';
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(21, -5, 2.2, 0, Math.PI * 2);
    ctx.arc(21, 5, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ff6b6b';
    ctx.fillRect(-23, -8, 2.5, 5);
    ctx.fillRect(-23, 3, 2.5, 5);

    // Number badge.
    ctx.fillStyle = 'rgba(12,11,20,0.78)';
    ctx.beginPath();
    ctx.arc(-7, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = car.color;
    ctx.font = `800 8px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(number, -7, 0.5);

    // Silhouette quirks: a low wing on TIDE, a wide tail on DUNE.
    if (car.name === 'TIDE') {
      ctx.fillStyle = '#2a2436';
      ctx.fillRect(-27, -12, 4, 24);
    }
    if (car.name === 'DUNE') {
      ctx.fillStyle = car.color;
      ctx.fillRect(-25, -13, 4, 26);
    }

    if (car.isPlayer) {
      ctx.strokeStyle = 'rgba(111,231,221,0.42)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 27, 17, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSpeedLines(world) {
    const car = world.player;
    const amount = Math.max(0, Math.min(1, (car.speed - 110) / 280));
    if (amount <= 0 || world.race.phase === 'title') return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + 0.17;
      const r = 280 + ((i * 37) % 90);
      const len = (22 + (i % 7) * 12) * amount;
      const x = VIEW.width / 2 + Math.cos(a) * r;
      const y = VIEW.height / 2 + Math.sin(a) * (r * 0.55);
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(111,231,221,0.14)' : 'rgba(255,244,223,0.11)';
      ctx.lineWidth = 1 + (i % 3) * 0.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len * 0.55);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawConfetti(world) {
    ctx.save();
    for (const c of world.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.globalAlpha = 0.9;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
    ctx.restore();
  }

  return { draw };
}
