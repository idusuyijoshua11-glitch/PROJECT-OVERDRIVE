import { T } from './timeline';

/** Synthesised intro sound: grid beeps, engine revs with gear shifts, whoosh, impact. Returns a stop function. */
export function playIntroSound(ctx: AudioContext): () => void {
  const t = ctx.currentTime;
  const LA = t + T.launch;
  const I = t + T.impact;
  const m = ctx.createGain();
  m.gain.value = 0.55;
  m.connect(ctx.destination);

  const noise = (d: number): AudioBufferSourceNode => {
    const n = Math.floor(ctx.sampleRate * d);
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const a = b.getChannelData(0);
    for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource();
    s.buffer = b;
    return s;
  };

  // grid beeps
  T.lights.forEach((d) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = 1000;
    g.gain.setValueAtTime(0.0001, t + d);
    g.gain.linearRampToValueAtTime(0.25, t + d + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.15);
    o.connect(g);
    g.connect(m);
    o.start(t + d);
    o.stop(t + d + 0.2);
  });

  // engine
  const eng = ctx.createOscillator();
  const filt = ctx.createBiquadFilter();
  const eg = ctx.createGain();
  eng.type = 'sawtooth';
  filt.type = 'lowpass';
  filt.Q.value = 7;
  const fr = eng.frequency;
  fr.setValueAtTime(50, t);
  const blips: [number, number][] = [[0.3, 90], [0.4, 60], [0.9, 110], [1, 70], [1.5, 130], [1.6, 80], [2, 150], [2.4, 140]];
  blips.forEach(([d, v]) => fr.linearRampToValueAtTime(v, t + d));
  fr.linearRampToValueAtTime(260, LA + 0.6);
  fr.linearRampToValueAtTime(160, LA + 0.7);
  fr.linearRampToValueAtTime(440, LA + 1.3);
  fr.linearRampToValueAtTime(260, LA + 1.4);
  fr.linearRampToValueAtTime(760, I);
  fr.exponentialRampToValueAtTime(55, I + 1.5);
  filt.frequency.setValueAtTime(300, t);
  filt.frequency.exponentialRampToValueAtTime(800, LA);
  filt.frequency.exponentialRampToValueAtTime(5000, I);
  filt.frequency.exponentialRampToValueAtTime(250, I + 1.5);
  eg.gain.setValueAtTime(0.0001, t);
  eg.gain.exponentialRampToValueAtTime(0.2, t + 0.4);
  eg.gain.exponentialRampToValueAtTime(0.3, LA);
  eg.gain.exponentialRampToValueAtTime(0.5, I - 0.05);
  eg.gain.exponentialRampToValueAtTime(0.12, I + 0.3);
  eg.gain.exponentialRampToValueAtTime(0.0001, I + 2.5);
  eng.connect(filt);
  filt.connect(eg);
  eg.connect(m);
  eng.start(t);
  eng.stop(I + 2.6);

  // whoosh into impact
  const wn = noise(3);
  const bp = ctx.createBiquadFilter();
  const wg = ctx.createGain();
  bp.type = 'bandpass';
  bp.Q.value = 0.8;
  bp.frequency.setValueAtTime(300, LA);
  bp.frequency.exponentialRampToValueAtTime(5000, I);
  wg.gain.setValueAtTime(0.0001, LA);
  wg.gain.exponentialRampToValueAtTime(0.45, I);
  wg.gain.exponentialRampToValueAtTime(0.0001, I + 0.5);
  wn.connect(bp);
  bp.connect(wg);
  wg.connect(m);
  wn.start(LA);

  // bass hit + crash
  const sub = ctx.createOscillator();
  const sg = ctx.createGain();
  sub.frequency.setValueAtTime(95, I);
  sub.frequency.exponentialRampToValueAtTime(28, I + 0.9);
  sg.gain.setValueAtTime(0, t);
  sg.gain.setValueAtTime(1, I);
  sg.gain.exponentialRampToValueAtTime(0.0001, I + 1);
  sub.connect(sg);
  sg.connect(m);
  sub.start(I);
  sub.stop(I + 1.1);
  const cr = noise(1);
  const hp = ctx.createBiquadFilter();
  const cg = ctx.createGain();
  hp.type = 'highpass';
  hp.frequency.value = 4000;
  cg.gain.setValueAtTime(0, t);
  cg.gain.setValueAtTime(0.5, I);
  cg.gain.exponentialRampToValueAtTime(0.0001, I + 0.9);
  cr.connect(hp);
  hp.connect(cg);
  cg.connect(m);
  cr.start(I);

  return () => {
    m.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    window.setTimeout(() => m.disconnect(), 400);
  };
}
