// Optional WebAudio: a soft engine oscillator and a filtered noise skid, muted
// until M. The game never waits for audio, and headless browsers can ignore it.

export function createAudio() {
  let context = null;
  let engine = null;
  let engineGain = null;
  let skidGain = null;
  let muted = true;

  function ensure() {
    if (context || muted) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    context = new Ctx();
    engine = context.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 62;
    engineGain = context.createGain();
    engineGain.gain.value = 0.025;
    engine.connect(engineGain).connect(context.destination);
    engine.start();

    const buffer = context.createBuffer(1, context.sampleRate * 0.5, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = context.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    skidGain = context.createGain();
    skidGain.gain.value = 0;
    noise.connect(filter).connect(skidGain).connect(context.destination);
    noise.start();
  }

  return {
    get muted() {
      return muted;
    },
    toggle() {
      muted = !muted;
      if (!muted) ensure();
      if (context) {
        if (muted) context.suspend();
        else context.resume();
      }
      return muted;
    },
    update(world) {
      if (muted || !context || !engine) return;
      const speed = world.player.speed / 430;
      engine.frequency.setTargetAtTime(54 + speed * 115, context.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(0.018 + speed * 0.028, context.currentTime, 0.08);
      const skid = world.player.drifting ? 0.028 : 0;
      skidGain.gain.setTargetAtTime(skid, context.currentTime, 0.05);
    },
  };
}
