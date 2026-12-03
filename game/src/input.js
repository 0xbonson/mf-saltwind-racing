// Keyboard state and the one-shot actions (Enter, P, R, M) the screens care about.
// Holding keys is read every frame; actions are drained once by the loop.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESET = 4;
export const ACTION_MUTE = 8;

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight', 'Enter', 'KeyP', 'KeyR', 'KeyM',
]);

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;

  function press(code) {
    if (GAME_KEYS.has(code)) {
      held.add(code);
      if (code === 'Enter') actions |= ACTION_CONFIRM;
      if (code === 'KeyP') actions |= ACTION_PAUSE;
      if (code === 'KeyR') actions |= ACTION_RESET;
      if (code === 'KeyM') actions |= ACTION_MUTE;
    }
  }

  function release(code) {
    held.delete(code);
  }

  window.addEventListener('keydown', (event) => {
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    if (!event.repeat) press(event.code);
  });
  window.addEventListener('keyup', (event) => release(event.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
    canvas.focus();
  });

  return {
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
    controls() {
      return {
        throttle: (held.has('KeyW') || held.has('ArrowUp')) ? 1 : 0,
        brake: (held.has('KeyS') || held.has('ArrowDown')) ? 1 : 0,
        steer: (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0),
        handbrake: held.has('Space'),
        nitro: held.has('ShiftLeft') || held.has('ShiftRight'),
      };
    },
  };
}
