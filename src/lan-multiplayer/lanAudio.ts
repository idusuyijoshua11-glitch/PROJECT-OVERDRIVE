/**
 * lanAudio.ts
 * Car sounds made with the Web Audio API (no sound files):
 * engine note that follows RPM and throttle, tyre screech when sliding,
 * wind/road roar with speed, nitro hiss and crash thuds.
 * Browsers only allow sound after a key press or tap, so call start() then.
 */

export type AudioInput = {
  rpm: number;
  throttle: number; // 0..1
  slip: number; // 0..1 tyre slide
  speed: number; // m/s
  nitro: boolean;
  offTrack: boolean;
};

export class RaceAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private engineOsc: OscillatorNode[] = [];
  private engineFilter!: BiquadFilterNode;
  private engineGain!: GainNode;
  private tyreGain!: GainNode;
  private windGain!: GainNode;
  private nitroGain!: GainNode;
  private rumbleGain!: GainNode;
  private noise!: AudioBuffer;
  private sources: AudioScheduledSourceNode[] = [];
  muted = false;

  get started() {
    return this.ctx !== null;
  }

  start() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);

    // white noise buffer shared by tyres / wind / nitro / impacts
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    /* engine: three oscillators -> soft distortion -> low-pass */
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / curve.length) * 2 - 1;
      curve[i] = Math.tanh(x * 2.4);
    }
    shaper.curve = curve;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = "lowpass";
    this.engineFilter.Q.value = 3;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const mix = ctx.createGain();
    mix.gain.value = 0.35;
    (["sawtooth", "square", "sine"] as OscillatorType[]).forEach((type, i) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = 40;
      const g = ctx.createGain();
      g.gain.value = [0.55, 0.3, 0.6][i];
      o.connect(g).connect(mix);
      o.start();
      this.engineOsc.push(o);
      this.sources.push(o);
    });
    mix.connect(shaper).connect(this.engineFilter).connect(this.engineGain).connect(this.master);

    const loopNoise = (filterType: BiquadFilterType, freq: number, q: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = filterType;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.master);
      src.start();
      this.sources.push(src);
      return g;
    };
    this.tyreGain = loopNoise("bandpass", 1750, 5);
    this.windGain = loopNoise("lowpass", 520, 0.7);
    this.nitroGain = loopNoise("highpass", 2600, 0.7);
    this.rumbleGain = loopNoise("lowpass", 140, 1.2);
  }

  update(p: AudioInput) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const f = Math.max(30, (p.rpm / 60) * 3); // ~V6 firing frequency
    this.engineOsc[0].frequency.setTargetAtTime(f, t, 0.025);
    this.engineOsc[1].frequency.setTargetAtTime(f * 0.5, t, 0.025);
    this.engineOsc[2].frequency.setTargetAtTime(f * 0.25, t, 0.025);
    this.engineFilter.frequency.setTargetAtTime(350 + p.throttle * 2400 + p.rpm * 0.18, t, 0.05);
    this.engineGain.gain.setTargetAtTime(0.1 + p.throttle * 0.16, t, 0.05);

    const v = Math.abs(p.speed);
    this.tyreGain.gain.setTargetAtTime(v > 4 ? Math.min(0.35, p.slip * 0.45) : 0, t, 0.04);
    this.windGain.gain.setTargetAtTime(Math.min(v / 60, 1) * 0.16, t, 0.1);
    this.nitroGain.gain.setTargetAtTime(p.nitro ? 0.09 : 0, t, 0.06);
    this.rumbleGain.gain.setTargetAtTime(p.offTrack && v > 3 ? Math.min(v / 25, 1) * 0.5 : 0, t, 0.05);
  }

  /** Thud for hitting a wall or another car. strength 0..1 */
  impact(strength: number) {
    const ctx = this.ctx;
    if (!ctx || strength <= 0.05) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 260 + strength * 600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.min(1, 0.25 + strength * 0.9), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35 + strength * 0.3);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 0.8);
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.55, this.ctx.currentTime, 0.05);
  }

  dispose() {
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
    }
    this.sources = [];
    void this.ctx?.close();
    this.ctx = null;
  }
}
