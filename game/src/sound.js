// Original sound, synthesised with WebAudio: an engine hum that follows the
// player's speed, countdown beeps, a crash thud, a boost whoosh and a finish
// fanfare. No audio files, nothing fetched. Sound starts only after a user
// gesture, and M mutes it.

export function createSound() {
  let context = null;
  let engine = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (context !== null) return true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      context = new Ctor();
      const osc = context.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 55;
      const osc2 = context.createOscillator();
      osc2.type = 'square';
      osc2.frequency.value = 28;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      osc.start();
      osc2.start();
      engine = { osc, osc2, filter };
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, seconds, when, type, gainValue) {
    if (!ensure() || muted) return;
    const t0 = context.currentTime + (when || 0);
    const osc = context.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(gainValue || 0.16, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  function noise(seconds, gainValue, filterFreq) {
    if (!ensure() || muted) return;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 900;
    const gain = context.createGain();
    gain.gain.value = gainValue || 0.25;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    source.start();
  }

  return {
    /** Call from any user gesture so the browser lets audio start. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    /** The engine follows the player's speed, 0..1 of top speed. */
    engine(speedRatio, onTrack) {
      if (!ensure() || muted) return;
      if (engineGain.gain.value === 0) engineGain.gain.setTargetAtTime(0.045, context.currentTime, 0.1);
      const f = 52 + speedRatio * 165 + (onTrack ? 0 : -14);
      engine.osc.frequency.setTargetAtTime(f, context.currentTime, 0.06);
      engine.osc2.frequency.setTargetAtTime(f / 2, context.currentTime, 0.06);
      engine.filter.frequency.setTargetAtTime(380 + speedRatio * 900, context.currentTime, 0.1);
    },
    engineOff() {
      if (engineGain) engineGain.gain.setTargetAtTime(0, context.currentTime, 0.08);
    },
    countdown(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.18, 0, 'sine', 0.2);
    },
    crash() {
      noise(0.22, 0.3, 700);
    },
    boost() {
      noise(0.5, 0.16, 2400);
      beep(660, 0.25, 0, 'triangle', 0.1);
    },
    lap() {
      beep(740, 0.14, 0, 'triangle', 0.16);
      beep(988, 0.2, 0.12, 'triangle', 0.16);
    },
    finish() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => beep(freq, 0.32, i * 0.14, 'triangle', 0.18));
    },
    toggleMute() {
      muted = !muted;
      if (muted && engineGain) engineGain.gain.value = 0;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
