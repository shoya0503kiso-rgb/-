"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MemberPicker, type PickedMember } from "@/components/admin/MemberPicker";
import { Alert, Button, Card, cx } from "@/components/ui";
import { formatMemberNo } from "@/lib/member-no";
import { deleteMatchAction, recordScoreAction } from "./actions";

const GAMES = {
  darts: { icon: "🎯", label: "ダーツ", rule: "今月いちばん良かった1回の点数で順位が決まります（何回入れてもOK。ベストが使われます）" },
  poker: { icon: "🃏", label: "ポーカー", rule: "今月の点数の合計で順位が決まります（遊ぶたびに入れてください）" },
} as const;
type Game = keyof typeof GAMES;

/** 点数を1人ずつ入れる。会員を選ぶ → 点数 → 登録 */
export function ScoreForm({ game, today }: { game: Game; today: string }) {
  const router = useRouter();
  const [member, setMember] = useState<PickedMember | null>(null);
  const [score, setScore] = useState("");
  const [points, setPoints] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const g = GAMES[game];

  async function submit() {
    if (!member) return setMsg({ kind: "error", text: "会員を選んでください" });
    if (score.trim() === "") return setMsg({ kind: "error", text: "点数を入れてください" });
    setBusy(true);
    const res = await recordScoreAction({ game, date, memberId: member.id, score: Number(score), points: Number(points || 0), note });
    setBusy(false);
    if (!res.ok) return setMsg({ kind: "error", text: res.error });
    setMsg({
      kind: "success",
      text: `${member.nickname} さん：${g.label} ${Number(score).toLocaleString()}点 を登録しました${Number(points) > 0 ? `（${Number(points).toLocaleString()}pt 付与）` : ""}`,
    });
    setMember(null);
    setScore("");
    setPoints("");
    setNote("");
    router.refresh();
  }

  return (
    <Card title={`${g.icon} ${g.label}の点数を入れる`}>
      <div className="space-y-4">
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{g.rule}</p>
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}

        <div>
          <div className="mb-1 text-sm font-bold text-slate-700">① 会員</div>
          {member ? (
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
              <span className="font-mono text-xs text-slate-400">{formatMemberNo(member.memberNo)}</span>
              <span className="flex-1 truncate text-lg font-bold">{member.nickname} さん</span>
              <button type="button" onClick={() => setMember(null)} className="text-sm text-rose-600 underline">
                選び直す
              </button>
            </div>
          ) : (
            <MemberPicker placeholder="ニックネーム・会員番号で検索して選ぶ" onPick={setMember} />
          )}
        </div>

        <label className="block">
          <span className="mb-1 block text-sm font-bold text-slate-700">② 点数</span>
          <input
            inputMode="numeric"
            value={score}
            onChange={(e) => setScore(e.target.value.replace(/[^0-9]/g, ""))}
            placeholder="例：650"
            className="w-full rounded-xl border border-slate-300 px-3 py-3 text-center text-3xl font-black tabular-nums focus:border-rose-400 focus:outline-none"
          />
        </label>

        <details className="rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200">
          <summary className="cursor-pointer font-bold text-slate-600">もちもちポイントもあげる・日付やメモ（任意）</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs text-slate-500">あげるポイント（なしなら空のまま）</span>
              <input
                inputMode="numeric"
                value={points}
                onChange={(e) => setPoints(e.target.value.replace(/[^0-9]/g, ""))}
                placeholder="0"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-slate-500">日付</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-slate-500">メモ（大会名など）</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={50} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </label>
          </div>
        </details>

        <Button onClick={submit} disabled={busy || !member || score === ""} className="w-full py-3 text-base">
          ③ 登録する
        </Button>
      </div>
    </Card>
  );
}

/** ダーツ / ポーカーの切り替え（大きいタブ） */
export function GameTabs({ game }: { game: Game }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {(Object.keys(GAMES) as Game[]).map((k) => (
        <a
          key={k}
          href={`/admin/results?g=${k}`}
          className={cx("rounded-xl py-3 text-center text-lg font-black", k === game ? "bg-rose-500 text-white shadow" : "bg-white text-slate-600 ring-1 ring-slate-200")}
        >
          {GAMES[k].icon} {GAMES[k].label}
        </a>
      ))}
    </div>
  );
}

export function DeleteMatchButton({ id }: { id: string }) {
  const router = useRouter();
  return (
    <button
      className="text-xs text-slate-400 hover:text-red-600"
      onClick={async () => {
        if (!confirm("この点数を取り消しますか？（一緒にあげたポイントも戻します）")) return;
        const res = await deleteMatchAction(id);
        if (!res.ok) alert(res.error);
        router.refresh();
      }}
    >
      取り消し
    </button>
  );
}
