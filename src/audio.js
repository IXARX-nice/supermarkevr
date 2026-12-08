// ---------------------------------------------------------------------------
//  Sons synthétisés (aucun fichier externe)
// ---------------------------------------------------------------------------
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambientStarted = false;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.42;
    this.master.connect(this.ctx.destination);
    this.startAmbient();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.05);
    }
  }

  startAmbient() {
    if (!this.ctx || this.ambientStarted) return;
    this.ambientStarted = true;
    const ctx = this.ctx;

    // ronronnement de frigo / néons
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0.055;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();

    // léger bourdon
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 60;
    const og = ctx.createGain();
    og.gain.value = 0.012;
    osc.connect(og).connect(this.master);
    osc.start();
  }

  tone({ freq = 440, freq2 = null, dur = 0.1, type = 'sine', gain = 0.2, when = 0 }) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (freq2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise({ dur = 0.12, gain = 0.15, freq = 1200, type = 'lowpass', when = 0 }) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t);
  }

  click() {
    this.tone({ freq: 720, dur: 0.05, type: 'square', gain: 0.07 });
  }

  coin() {
    this.tone({ freq: 1480, dur: 0.05, type: 'triangle', gain: 0.09 });
    this.tone({ freq: 1960, dur: 0.08, type: 'triangle', gain: 0.07, when: 0.04 });
  }

  scan() {
    this.tone({ freq: 1320, dur: 0.07, type: 'square', gain: 0.12 });
    this.tone({ freq: 1760, dur: 0.09, type: 'square', gain: 0.1, when: 0.07 });
  }

  cash() {
    this.noise({ dur: 0.18, gain: 0.1, freq: 2600, type: 'highpass' });
    this.tone({ freq: 523, dur: 0.22, type: 'triangle', gain: 0.16 });
    this.tone({ freq: 659, dur: 0.22, type: 'triangle', gain: 0.14, when: 0.06 });
    this.tone({ freq: 784, dur: 0.3, type: 'triangle', gain: 0.14, when: 0.12 });
  }

  error() {
    this.tone({ freq: 180, freq2: 120, dur: 0.18, type: 'sawtooth', gain: 0.14 });
    this.tone({ freq: 150, freq2: 100, dur: 0.2, type: 'sawtooth', gain: 0.12, when: 0.2 });
  }

  ding() {
    this.tone({ freq: 880, dur: 0.35, type: 'sine', gain: 0.16 });
    this.tone({ freq: 1320, dur: 0.4, type: 'sine', gain: 0.12, when: 0.12 });
  }

  alarm() {
    this.tone({ freq: 780, dur: 0.16, type: 'square', gain: 0.13 });
    this.tone({ freq: 520, dur: 0.16, type: 'square', gain: 0.13, when: 0.18 });
  }

  punch() {
    this.noise({ dur: 0.1, gain: 0.28, freq: 700, type: 'lowpass' });
    this.tone({ freq: 110, freq2: 55, dur: 0.16, type: 'sine', gain: 0.32 });
  }

  pickup() {
    this.tone({ freq: 420, freq2: 660, dur: 0.07, type: 'sine', gain: 0.09 });
  }

  place() {
    this.tone({ freq: 150, freq2: 90, dur: 0.12, type: 'sine', gain: 0.16 });
    this.noise({ dur: 0.07, gain: 0.06, freq: 600 });
  }

  buy() {
    this.tone({ freq: 330, dur: 0.1, type: 'triangle', gain: 0.12 });
    this.tone({ freq: 494, dur: 0.14, type: 'triangle', gain: 0.12, when: 0.08 });
  }

  denied() {
    this.tone({ freq: 220, dur: 0.1, type: 'square', gain: 0.1 });
    this.tone({ freq: 180, dur: 0.14, type: 'square', gain: 0.1, when: 0.12 });
  }

  dayEnd() {
    this.tone({ freq: 523, dur: 0.3, type: 'sine', gain: 0.15 });
    this.tone({ freq: 659, dur: 0.3, type: 'sine', gain: 0.15, when: 0.18 });
    this.tone({ freq: 784, dur: 0.45, type: 'sine', gain: 0.15, when: 0.36 });
  }
}
