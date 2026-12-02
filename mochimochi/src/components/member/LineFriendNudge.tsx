"use client";

import { useEffect, useState } from "react";

/**
 * 公式LINE の友だち追加のおさそい。
 * LINE ログインのときの「友だち追加オプション（Aggressive）」で追加しなかった人にだけ、ホームなどの上に小さく出す。
 * LINE で連携済みの人だけが対象。LIFF の getFriendship で、友だちかどうかを確かめる（確かめられないときは出さない）
 */
export function LineFriendNudge({ liffId, addFriendUrl }: { liffId: string; addFriendUrl: string }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    let cancelled = false;
    try {
      // 「あとで」を押した日は出さない
      if (localStorage.getItem("mm-friend-later") === new Date().toDateString()) return;
    } catch {}
    (async () => {
      try {
        const liff = (await import("@line/liff")).default;
        await liff.init({ liffId });
        if (cancelled || !liff.isLoggedIn()) return;
        const f = await liff.getFriendship();
        if (!cancelled && !f.friendFlag) setShow(true);
      } catch {
        // LINE の外で開いている・通信できないなどのときは何もしない
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [liffId]);

  if (!show) return null;
  return (
    <div className="mb-4 rounded-2xl bg-white p-3 text-center shadow-sm ring-1 ring-emerald-200">
      <p className="text-sm font-bold text-slate-700">公式LINE を友だち追加しよう</p>
      <p className="mt-0.5 text-xs text-slate-500">イベントやポイントアップの日をお知らせします</p>
      <div className="mt-2 flex gap-2">
        <a href={addFriendUrl} className="flex-1 rounded-xl bg-[#06C755] py-2 text-sm font-bold text-white">
          友だち追加する
        </a>
        <button
          onClick={() => {
            try {
              localStorage.setItem("mm-friend-later", new Date().toDateString());
            } catch {}
            setShow(false);
          }}
          className="rounded-xl px-3 text-xs text-slate-500 ring-1 ring-slate-200"
        >
          あとで
        </button>
      </div>
    </div>
  );
}
