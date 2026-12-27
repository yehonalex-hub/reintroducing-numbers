// Subtle Web Audio API harmonic chime engine for category transitions & cell clicks.

const PENTATONIC_HZ = [
  220.0,   // A3
  246.94,  // B3
  277.18,  // C#4
  329.63,  // E4
  369.99,  // F#4
  440.0,   // A4
  493.88,  // B4
  554.37,  // C#5
  659.25,  // E5
  739.99,  // F#5
  880.0,   // A5
];

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.ensureContext();
      this.playNote(5, 0.08, 0.25);
    }
    return this.enabled;
  }

  playNote(scaleIndex, volume = 0.06, duration = 0.45, delay = 0) {
    if (!this.enabled) return;
    this.ensureContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const freq = PENTATONIC_HZ[((scaleIndex % PENTATONIC_HZ.length) + PENTATONIC_HZ.length) % PENTATONIC_HZ.length];

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playTransition(categoryIndex, count) {
    if (!this.enabled) return;
    const base = categoryIndex % 6;
    this.playNote(base, 0.055, 0.6, 0);
    this.playNote(base + 2, 0.045, 0.55, 0.055);
    if (count <= 20) {
      this.playNote(base + 4, 0.04, 0.65, 0.11);
    }
  }

  playCellClick(n) {
    if (!this.enabled) return;
    this.playNote(n % PENTATONIC_HZ.length, 0.05, 0.28, 0);
  }
}

export const soundEngine = new SoundEngine();
