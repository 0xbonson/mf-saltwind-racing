// Boot, the fixed-step loop and input routing. ?shot=name&seed=N stages a posed
// frame, paints it twice and sets window.__shotReady for the screenshot driver.

import { STEP } from './config.js';
import { createRng } from './rng.js';
import { createWorld, beginRace, updateRace } from './race.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESET, ACTION_MUTE } from './input.js';
import { createRenderer } from './render.js';
import { resetCarToCheckpoint } from './car.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed, createRng(seed));
const renderer = createRenderer(canvas);
window.__saltwind = world;

function announce(message) {
  if (status) status.textContent = message;
}

function paintShot(name) {
  stageShot(name, world, seed);
  let frames = 0;
  function paint() {
    renderer.draw(world);
    frames += 1;
    if (frames >= 2) {
      window.__shotReady = true;
      return;
    }
    requestAnimationFrame(paint);
  }
  requestAnimationFrame(paint);
}

function run() {
  const input = createInput(canvas);
  const audio = createAudio();
  let accumulator = 0;
  let last = performance.now();
  let pausedFrom = null;

  function togglePause() {
    if (world.race.phase === 'paused') {
      world.race.phase = pausedFrom ?? 'racing';
      pausedFrom = null;
      announce('Racing.');
      return;
    }
    if (world.race.phase === 'racing' || world.race.phase === 'countdown') {
      pausedFrom = world.race.phase;
      world.race.phase = 'paused';
      announce('Paused.');
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      announce(audio.toggle() ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (world.race.phase === 'title' || world.race.phase === 'finished')) {
      beginRace(world);
      announce('Three laps. Go.');
    }
    if (actions & ACTION_PAUSE) togglePause();
    if (actions & ACTION_RESET && world.race.phase === 'racing') {
      resetCarToCheckpoint(world, world.player);
      world.race.message = 'BACK ON THE LINE';
      world.race.messageTime = 1.1;
      announce('Reset to the last checkpoint.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    // Clamp frame delta to avoid large catch-up bursts after tab switches.
    accumulator += Math.min((now - last) / 1000, 0.25);
    last = now;
    handleActions();
    while (accumulator >= STEP) {
      updateRace(world, STEP, input);
      accumulator -= STEP;
    }
    audio.update(world);
    renderer.draw(world);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && world.race.phase === 'racing') {
      pausedFrom = 'racing';
      world.race.phase = 'paused';
      announce('Paused.');
    }
  });

  announce('Saltwind. Press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) paintShot(shot);
else run();
