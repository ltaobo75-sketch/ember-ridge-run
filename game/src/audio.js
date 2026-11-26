// Synthesised sound: engine drone, wind, ring chimes and impacts.
// One clear job: every sound the game makes, generated live — no audio files.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let windGain = null;
  let windSource = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return;
    started = true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return;
    }
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'sawtooth';
    engineOsc2.frequency.value = 82;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    engineOsc2.start();

    // Wind: looped noise through a bandpass, loudness follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    windSource = ctx.createBufferSource();
    windSource.buffer = buffer;
    windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSource.start();
  }

  function tone(freq, at, dur, vol, type) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(vol, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  return {
    /** Call from the first user gesture; browsers need one. */
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    },
    /** Per-frame: throttle 0..1, speed m/s, flying or not. */
    update(throttle, speed, flying) {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      const target = flying ? 0.05 + throttle * 0.16 : 0;
      engineGain.gain.setTargetAtTime(target, now, 0.1);
      engineOsc.frequency.setTargetAtTime(48 + throttle * 55, now, 0.1);
      engineOsc2.frequency.setTargetAtTime(72 + throttle * 82, now, 0.1);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.22, speed * 0.0022) : 0, now, 0.15);
    },
    /** Three-note chime when a ring is threaded. */
    ring() {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      tone(660, now, 0.35, 0.22);
      tone(880, now + 0.09, 0.4, 0.22);
      tone(1320, now + 0.18, 0.55, 0.18);
    },
    /** Soft thud on touchdown. */
    thud() {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      tone(70, now, 0.25, 0.4, 'triangle');
      tone(46, now, 0.35, 0.3, 'sine');
    },
    /** Noise burst and low boom on a crash. */
    crash() {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      const len = Math.floor(ctx.sampleRate * 0.5);
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = 0.5;
      src.connect(gain);
      gain.connect(master);
      src.start(now);
      tone(55, now, 0.7, 0.4, 'sine');
    },
    /** Short fanfare when a mission is complete. */
    fanfare() {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      [523, 659, 784, 1047].forEach((f, i) => tone(f, now + i * 0.12, 0.5, 0.2));
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
  };
}
