// なでなでの「もちっ」という音。端末の読み上げは使わず、ブラウザの中で音を作る（WebAudio）
// 3種類から選べる（お店でいちばん可愛いと思うものを使う）
//   koe  ：小動物がしゃべったような「もちっ」（声のひびき＝フォルマントを付けた、高くてちいさな声）
//   puni ：ぷゅっと鳴る、おもちゃのような音
//   pon  ：ぽにゅっと弾む、水玉のような音
// どれも毎回すこしだけ高さを変えて、くり返しなでても機械っぽく聞こえないようにする

export type MochiVoice = "koe" | "puni" | "pon";
export const MOCHI_VOICES: { id: MochiVoice; label: string }[] = [
  { id: "puni", label: "ぷゅっ（おもちゃ）・おすすめ" },
  { id: "koe", label: "もちっ（ちいさな声）" },
  { id: "pon", label: "ぽにゅっ（水玉）" },
];

function env(g: GainNode, at: number, attack: number, peak: number, dur: number) {
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
}

/** ゆらぎ（ビブラート）。声やおもちゃの音を、いきいきさせる */
function vibrato(c: AudioContext, target: AudioParam, at: number, dur: number, rate: number, depth: number) {
  const lfo = c.createOscillator();
  const g = c.createGain();
  lfo.frequency.value = rate;
  g.gain.value = depth;
  lfo.connect(g).connect(target);
  lfo.start(at);
  lfo.stop(at + dur + 0.05);
}

/** ちいさな声の「もちっ」：高い声に「お」→「い」の口の形（フォルマント）を付け、間に「ち」の息を入れる */
function koe(c: AudioContext, out: AudioNode, t: number, k: number) {
  const dur = 0.3;
  const src = c.createOscillator();
  src.type = "sawtooth";
  // 声の高さ：「も」で少し上がって、「ち」でさらに高く、最後にちょっと下がる（甘えた感じ）
  src.frequency.setValueAtTime(520 * k, t);
  src.frequency.exponentialRampToValueAtTime(700 * k, t + 0.1);
  src.frequency.setValueAtTime(840 * k, t + 0.15);
  src.frequency.exponentialRampToValueAtTime(760 * k, t + dur);
  vibrato(c, src.frequency, t, dur, 7, 14 * k);

  // 口の形：「お」(F1 600 / F2 1100) から「い」(F1 400 / F2 3000) へ
  const voiceOut = c.createGain();
  const formants: [number, number, number, number][] = [
    // [「お」の周波数, 「い」の周波数, Q, 音量]
    [650, 420, 6, 1],
    [1150, 2900, 9, 0.55],
    [3000, 3700, 12, 0.18],
  ];
  for (const [fo, fi, q, vol] of formants) {
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = q;
    bp.frequency.setValueAtTime(fo, t);
    bp.frequency.setValueAtTime(fo, t + 0.11);
    bp.frequency.exponentialRampToValueAtTime(fi, t + 0.16);
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(bp).connect(g).connect(voiceOut);
  }
  // 「m」：はじめは口を閉じた、こもった音から開く
  const lip = c.createBiquadFilter();
  lip.type = "lowpass";
  lip.frequency.setValueAtTime(350, t);
  lip.frequency.exponentialRampToValueAtTime(5000, t + 0.045);
  const vg = c.createGain();
  vg.gain.setValueAtTime(0.0001, t);
  vg.gain.exponentialRampToValueAtTime(0.9, t + 0.03);
  vg.gain.setValueAtTime(0.9, t + 0.1);
  vg.gain.exponentialRampToValueAtTime(0.25, t + 0.125); // 「ち」の前で一瞬すぼむ
  vg.gain.exponentialRampToValueAtTime(0.75, t + 0.16);
  vg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  voiceOut.connect(lip).connect(vg).connect(out);
  src.start(t);
  src.stop(t + dur + 0.05);

  // 「ち」の息（短い、高いシャッ）
  const len = Math.floor(c.sampleRate * 0.05);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource();
  n.buffer = buf;
  const nf = c.createBiquadFilter();
  nf.type = "bandpass";
  nf.frequency.value = 5200;
  nf.Q.value = 1.4;
  const ng = c.createGain();
  env(ng, t + 0.115, 0.006, 0.22, 0.045);
  n.connect(nf).connect(ng).connect(out);
  n.start(t + 0.115);
}

/** おもちゃの「ぷゅっ」：ふにっと上がって、ふるえる */
function puni(c: AudioContext, out: AudioNode, t: number, k: number) {
  const o = c.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(700 * k, t);
  o.frequency.exponentialRampToValueAtTime(1400 * k, t + 0.08);
  o.frequency.exponentialRampToValueAtTime(1150 * k, t + 0.2);
  vibrato(c, o.frequency, t, 0.22, 18, 60 * k);
  const o2 = c.createOscillator();
  o2.type = "triangle";
  o2.frequency.setValueAtTime(1400 * k, t);
  o2.frequency.exponentialRampToValueAtTime(2800 * k, t + 0.08);
  o2.frequency.exponentialRampToValueAtTime(2300 * k, t + 0.2);
  const g = c.createGain();
  env(g, t, 0.015, 0.45, 0.22);
  const g2 = c.createGain();
  g2.gain.value = 0.12;
  o.connect(g);
  o2.connect(g2).connect(g);
  g.connect(out);
  o.start(t);
  o2.start(t);
  o.stop(t + 0.3);
  o2.stop(t + 0.3);
}

/** 水玉の「ぽにゅっ」：ぽっと弾けて、にゅっと伸びる */
function pon(c: AudioContext, out: AudioNode, t: number, k: number) {
  const o = c.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(1300 * k, t);
  o.frequency.exponentialRampToValueAtTime(480 * k, t + 0.05);
  o.frequency.exponentialRampToValueAtTime(820 * k, t + 0.17);
  const g = c.createGain();
  env(g, t, 0.004, 0.55, 0.2);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.25);
  // 小さなあぶく
  const b = c.createOscillator();
  b.type = "sine";
  b.frequency.setValueAtTime(1800 * k, t + 0.12);
  b.frequency.exponentialRampToValueAtTime(2400 * k, t + 0.17);
  const bg = c.createGain();
  env(bg, t + 0.12, 0.004, 0.16, 0.07);
  b.connect(bg).connect(out);
  b.start(t + 0.12);
  b.stop(t + 0.22);
}

/** 「もちっ」を1回鳴らす。step はなでた回数（少しずつ音の高さをゆらす）。at はテスト用の開始時刻 */
export function playMochi(c: AudioContext, step = 0, voice: MochiVoice = "puni", at?: number) {
  const t = (at ?? c.currentTime) + 0.005;
  // 角の取れた、やわらかい音にする
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = voice === "koe" ? 6000 : 3800;
  const master = c.createGain();
  master.gain.value = voice === "koe" ? 0.6 : 0.55;
  lp.connect(master).connect(c.destination);
  const k = 1 + (((step * 7) % 5) - 2) * 0.03 + (Math.random() - 0.5) * 0.03; // ±8%くらい
  if (voice === "puni") puni(c, lp, t, k);
  else if (voice === "pon") pon(c, lp, t, k);
  else koe(c, lp, t, k);
}
