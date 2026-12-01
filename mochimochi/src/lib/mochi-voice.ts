// なでなでの「もちっ」という音。声の読み上げはやめて、ブラウザの中で、やわらかい音を作る（WebAudio）
//   「も」：ぷにっと沈んでふくらむ、丸い音（低めから上がる）
//   「ち」：小さく弾む、高い音
// 毎回すこしだけ高さを変えて、くり返しなでても機械っぽく聞こえないようにする

type Ctx = AudioContext;

function blip(c: Ctx, out: AudioNode, at: number, from: number, peak: number, to: number, dur: number, vol: number) {
  const o = c.createOscillator();
  const o2 = c.createOscillator(); // 1オクターブ上をうすく重ねて、まるい中にもかわいさを出す
  const g = c.createGain();
  const g2 = c.createGain();
  o.type = "sine";
  o2.type = "triangle";
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(peak, at + dur * 0.35);
  o.frequency.exponentialRampToValueAtTime(to, at + dur);
  o2.frequency.setValueAtTime(from * 2, at);
  o2.frequency.exponentialRampToValueAtTime(peak * 2, at + dur * 0.35);
  o2.frequency.exponentialRampToValueAtTime(to * 2, at + dur);
  // ふわっと立ち上がって、すっと消える（プチッという雑音が出ないように）
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  g2.gain.value = 0.18;
  o.connect(g);
  o2.connect(g2).connect(g);
  g.connect(out);
  o.start(at);
  o2.start(at);
  o.stop(at + dur + 0.02);
  o2.stop(at + dur + 0.02);
}

/** 「もちっ」を1回鳴らす。step はなでた回数（少しずつ音の高さをゆらす） */
export function playMochi(c: Ctx, step = 0) {
  const t = c.currentTime + 0.005;
  // 角の取れた音にする
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 2600;
  lp.Q.value = 0.7;
  const master = c.createGain();
  master.gain.value = 0.55;
  lp.connect(master).connect(c.destination);

  const k = 1 + (((step * 7) % 5) - 2) * 0.035 + (Math.random() - 0.5) * 0.03; // ±10%くらい
  // も：ぷにっ（沈んでからふくらむ）
  blip(c, lp, t, 360 * k, 560 * k, 470 * k, 0.15, 0.5);
  // ち：ぴょこっ
  blip(c, lp, t + 0.1, 900 * k, 1250 * k, 1080 * k, 0.09, 0.32);
}
