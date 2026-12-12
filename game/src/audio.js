// Tiny WebAudio synth for Mochi's Yarn Maze: no audio files, every sound
// is an oscillator envelope. Created lazily on the first user gesture so
// the browser autoplay policy is never tripped.

export class SoundBox {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, { type = 'sine', dur = 0.18, vol = 0.25, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  step() { this.tone(180 + Math.random() * 60, { type: 'triangle', dur: 0.07, vol: 0.05 }); }
  bump() { this.tone(110, { type: 'triangle', dur: 0.12, vol: 0.12, slideTo: 70 }); }
  collect() {
    this.tone(880, { dur: 0.14, vol: 0.2 });
    this.tone(1318, { dur: 0.22, vol: 0.2, delay: 0.07 });
  }
  sniff() { this.tone(520, { type: 'triangle', dur: 0.3, vol: 0.14, slideTo: 940 }); }
  meow() {
    // A two-part pitch bend reads as a friendly "mrrp" at this size.
    this.tone(620, { type: 'sawtooth', dur: 0.16, vol: 0.05, slideTo: 880 });
    this.tone(880, { type: 'sawtooth', dur: 0.22, vol: 0.05, slideTo: 540, delay: 0.15 });
  }
  win() {
    [523, 659, 784, 1046].forEach((f, i) =>
      this.tone(f, { type: 'triangle', dur: 0.34, vol: 0.22, delay: i * 0.11 }));
    this.meow();
  }
  click() { this.tone(700, { type: 'triangle', dur: 0.06, vol: 0.1 }); }
}
