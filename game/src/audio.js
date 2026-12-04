// Sound, generated, nothing loaded: a few short WebAudio oscillator blips, so the game
// needs no audio files and still answers a scan, a harvest and a discovery. Silent until the
// first user gesture (browsers demand one), and M mutes it.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context !== null) return context;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    } catch {
      return null;
    }
    return context;
  }

  /** A note that slides from one frequency to another. */
  function blip(from, to, seconds, type, gainValue, when) {
    const ac = ensure();
    if (ac === null || muted) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const start = ac.currentTime + (when || 0);
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + seconds);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainValue || 0.08, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  return {
    /** The player did something: unlock the context for the sounds after it. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    scan() {
      blip(880, 1320, 0.22, 'sine', 0.07);
    },
    harvest() {
      blip(660, 660, 0.1, 'triangle', 0.07);
      blip(990, 990, 0.14, 'triangle', 0.07, 0.09);
    },
    discover() {
      blip(523, 523, 0.12, 'sine', 0.07);
      blip(659, 659, 0.12, 'sine', 0.07, 0.11);
      blip(784, 784, 0.2, 'sine', 0.08, 0.22);
    },
    hit() {
      blip(180, 60, 0.25, 'sawtooth', 0.1);
    },
    warn() {
      blip(440, 330, 0.18, 'square', 0.05);
    },
    win() {
      blip(523, 523, 0.14, 'sine', 0.08);
      blip(659, 659, 0.14, 'sine', 0.08, 0.13);
      blip(784, 784, 0.14, 'sine', 0.08, 0.26);
      blip(1047, 1047, 0.3, 'sine', 0.09, 0.39);
    },
  };
}
