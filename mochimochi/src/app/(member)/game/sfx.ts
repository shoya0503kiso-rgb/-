"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

// ゲームの効果音。音声ファイルは使わず、ブラウザの中で音を作る（WebAudio）
// 最初の音は必ずタップの中で鳴らす（スマホは操作の前に音を出せないため）

const STORAGE_KEY = "mm-sfx";

type ToneOpts = { type?: OscillatorType; vol?: number; at?: number; slide?: number };

export function useSfx() {
  const ctxRef = useRef<AudioContext | null>(null);
  const [on, setOn] = useState(true);

  useEffect(() => {
    try {
      if (localStorage.getItem(STORAGE_KEY) === "off") setOn(false);
    } catch {
      // 保存できない端末では毎回オン
    }
  }, []);

  const toggle = useCallback(() => {
    setOn((v) => {
      const next = !v;
      try {
        localStorage.setItem(STORAGE_KEY, next ? "on" : "off");
      } catch {}
      return next;
    });
  }, []);

  const ctx = useCallback(() => {
    if (!on) return null;
    if (!ctxRef.current) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctxRef.current = new AC();
    }
    if (ctxRef.current.state === "suspended") void ctxRef.current.resume();
    return ctxRef.current;
  }, [on]);

  const tone = useCallback(
    (freq: number, dur: number, { type = "square", vol = 0.08, at = 0, slide }: ToneOpts = {}) => {
      const c = ctx();
      if (!c) return;
      const t = c.currentTime + at;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    },
    [ctx],
  );

  const noise = useCallback(
    (dur: number, { vol = 0.15, at = 0, hp = 800 }: { vol?: number; at?: number; hp?: number } = {}) => {
      const c = ctx();
      if (!c) return;
      const t = c.currentTime + at;
      const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const src = c.createBufferSource();
      src.buffer = buf;
      const f = c.createBiquadFilter();
      f.type = "highpass";
      f.frequency.value = hp;
      const g = c.createGain();
      g.gain.value = vol;
      src.connect(f).connect(g).connect(c.destination);
      src.start(t);
    },
    [ctx],
  );

  return useMemo(
    () => ({
      on,
      toggle,
      /** タップの中で呼んで、あとから鳴らす音を出せるようにしておく（iPhone 対策） */
      unlock: () => {
        // 古い iOS は音を1回鳴らすまで無音のままなので、聞こえない音を一瞬だけ鳴らす
        const c = ctx();
        if (!c) return;
        const src = c.createBufferSource();
        src.buffer = c.createBuffer(1, 1, c.sampleRate);
        src.connect(c.destination);
        src.start();
      },
      /** 手やサイコロの目が切り替わるカチカチ */
      tick: () => tone(1100, 0.03, { type: "square", vol: 0.025 }),
      /** 「じゃん」「けん」「ぽん」 */
      chant: (i: number) => tone([523, 659, 880][i] ?? 880, 0.16, { type: "triangle", vol: 0.14 }),
      /** 手を出した瞬間のドン */
      hit: () => {
        tone(150, 0.3, { type: "sine", vol: 0.4, slide: 45 });
        noise(0.12, { vol: 0.22, hp: 250 });
      },
      /** どんぶりの中でサイコロが転がる音 */
      roll: () => {
        for (let i = 0; i < 9; i++) noise(0.025, { vol: 0.1 + Math.random() * 0.08, at: i * 0.1 + Math.random() * 0.04, hp: 2600 });
      },
      /** サイコロが止まるカラン */
      clack: () => {
        noise(0.05, { vol: 0.3, hp: 1800 });
        tone(1500, 0.06, { type: "triangle", vol: 0.06 });
      },
      win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.24, { type: "triangle", vol: 0.13, at: i * 0.1 })),
      /** 役が出たときのファンファーレ */
      fanfare: () =>
        (
          [
            [523, 0],
            [523, 0.12],
            [523, 0.24],
            [659, 0.36],
            [784, 0.6],
            [1047, 0.84],
          ] as const
        ).forEach(([f, at]) => tone(f, 0.32, { type: "square", vol: 0.07, at })),
      lose: () => [392, 370, 349, 262].forEach((f, i) => tone(f, 0.36, { type: "sawtooth", vol: 0.045, at: i * 0.28 })),
      draw: () => {
        tone(660, 0.12, { type: "triangle", vol: 0.12 });
        tone(660, 0.14, { type: "triangle", vol: 0.12, at: 0.16 });
      },
      /** 宝くじ：カードをめくる「ぽん」。step（0〜3）でだんだん高くなる */
      pon: (step: number) => {
        const f = [523, 587, 659, 784][step] ?? 784;
        noise(0.04, { vol: 0.05, hp: 3000 });
        tone(f, 0.22, { type: "sine", vol: 0.16 });
        tone(f * 2, 0.12, { type: "triangle", vol: 0.03, at: 0.01 });
      },
      /** 宝くじ：まだ当たりが残っているときの「どきっ」 */
      doki: () => {
        tone(196, 0.14, { type: "sine", vol: 0.22 });
        tone(196, 0.16, { type: "sine", vol: 0.16, at: 0.2 });
      },
      /** 宝くじ：当たりのきらきら（やさしい鈴） */
      kira: () =>
        [1047, 1319, 1568, 2093, 1568, 2093].forEach((f, i) => tone(f, 0.5, { type: "sine", vol: 0.07, at: i * 0.09 })),
      /** 宝くじ：はじまりのドラムロール（だんだん速く、だんだん大きく） */
      drum: (sec: number) => {
        let t = 0;
        let gap = 0.13;
        while (t < sec) {
          const v = 0.06 + (t / sec) * 0.14;
          noise(0.05, { vol: v, at: t, hp: 180 });
          tone(110, 0.06, { type: "sine", vol: v * 1.4, at: t });
          t += gap;
          gap = Math.max(0.05, gap * 0.93);
        }
        tone(147, 0.35, { type: "sine", vol: 0.3, at: sec, slide: 60 });
        noise(0.2, { vol: 0.2, at: sec, hp: 120 });
      },
      /** 宝くじ：当たったときの「やったー！」っぽい、はずむメロディ */
      yatta: () =>
        (
          [
            [784, 0],
            [988, 0.1],
            [1175, 0.2],
            [1568, 0.34],
            [1319, 0.5],
            [1568, 0.62],
          ] as const
        ).forEach(([f, at]) => tone(f, 0.22, { type: "triangle", vol: 0.11, at })),
      /** 宝くじ：はずれの「ぽわん」（悲しすぎない） */
      powan: () => {
        tone(523, 0.35, { type: "sine", vol: 0.1, slide: 392 });
        tone(392, 0.45, { type: "sine", vol: 0.08, at: 0.28, slide: 330 });
      },
      /** 宝くじ：券が出てくる「しゅっ」 */
      paper: () => {
        noise(0.12, { vol: 0.08, hp: 2200 });
        tone(880, 0.1, { type: "sine", vol: 0.06, at: 0.08, slide: 1320 });
      },
      coin: () => {
        tone(988, 0.08, { type: "square", vol: 0.06 });
        tone(1319, 0.3, { type: "square", vol: 0.06, at: 0.08 });
      },
    }),
    [on, toggle, ctx, tone, noise],
  );
}

export type Sfx = ReturnType<typeof useSfx>;
