// Bunyi enjin + hon + hujan (Web Audio API — tiada fail luar)
export class AudioKit {
  constructor() {
    this.ctx = null;
    this.started = false;
  }

  start() {
    if (this.started) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);

      // engine: sawtooth + lowpass
      this.osc = this.ctx.createOscillator();
      this.osc.type = 'sawtooth';
      this.osc.frequency.value = 60;
      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'square';
      this.osc2.frequency.value = 30;
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 700;
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0.0;
      this.osc.connect(this.filter);
      this.osc2.connect(this.filter);
      this.filter.connect(this.gain);
      this.gain.connect(this.master);
      this.osc.start(); this.osc2.start();

      // rain noise
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
      this.rainSrc = this.ctx.createBufferSource();
      this.rainSrc.buffer = buf; this.rainSrc.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.6;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      this.rainSrc.connect(bp); bp.connect(this.rainGain); this.rainGain.connect(this.master);
      this.rainSrc.start();

      this.started = true;
    } catch (e) {
      console.warn('audio init gagal', e);
    }
  }

  update(speed, throttle, night) {
    if (!this.started) return;
    const s = Math.min(1, Math.abs(speed) / 30);
    const f = 55 + s * 190 + (throttle > 0 ? 20 : 0);
    const now = this.ctx.currentTime;
    this.osc.frequency.setTargetAtTime(f, now, 0.06);
    this.osc2.frequency.setTargetAtTime(f * 0.5, now, 0.06);
    this.filter.frequency.setTargetAtTime(400 + s * 1800, now, 0.08);
    this.gain.gain.setTargetAtTime(0.02 + s * 0.11 + (throttle > 0 ? 0.03 : 0), now, 0.1);
  }

  horn() {
    if (!this.started) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'square'; o.frequency.value = 420;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    o.connect(g); g.connect(this.master);
    o.start(now); o.stop(now + 0.36);
  }

  blip(freq = 880, dur = 0.12, type = 'sine', vol = 0.1) {
    if (!this.started) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g); g.connect(this.master);
    o.start(now); o.stop(now + dur + 0.02);
  }

  setRain(v) {
    if (!this.started) return;
    this.rainGain.gain.setTargetAtTime(v * 0.09, this.ctx.currentTime, 0.4);
  }
}
