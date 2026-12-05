"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MemberPicker } from "@/components/admin/MemberPicker";
import { Alert, Card, Empty } from "@/components/ui";
import { submarineAction } from "./actions";

type Row = { id: string; nickname: string; count: number; rank: number };

export function SubmarineBoard({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  /** 直前に＋1した人（すぐ取り消せるように） */
  const [last, setLast] = useState<{ id: string; nickname: string } | null>(null);

  async function change(id: string, nickname: string, delta: 1 | -1) {
    setBusy(id);
    const res = await submarineAction(id, delta);
    setBusy(null);
    if (res.ok) {
      setMsg({ kind: "success", text: `${nickname} さん ${delta > 0 ? "＋1" : "−1"} → 今月 ${res.data!.count}杯` });
      setLast(delta > 0 ? { id, nickname } : null);
    } else {
      setMsg({ kind: "error", text: res.error });
      setLast(null);
    }
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Card title="🍺 飲んだ人に ＋1">
        <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm text-slate-600">
          <li>下の欄に、飲んだ人のニックネームか会員番号を入れる</li>
          <li>出てきた名前を押す → その人に <b>1杯</b> 足されます</li>
        </ol>
        <MemberPicker placeholder="ニックネーム・会員番号で検索" onPick={(m) => change(m.id, m.nickname, 1)} />
        {msg && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="flex-1">
              <Alert kind={msg.kind}>{msg.text}</Alert>
            </div>
            {last && (
              <button
                disabled={busy === last.id}
                onClick={() => change(last.id, last.nickname, -1)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 disabled:opacity-50"
              >
                まちがえた（−1）
              </button>
            )}
          </div>
        )}
      </Card>
      <Card title="今月の杯数（ここからも ＋1 / −1 できます）">
        {rows.length === 0 ? (
          <Empty>今月はまだ記録がありません</Empty>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2">
                <span className="w-8 text-center font-bold text-slate-500">{r.rank}</span>
                <span className="min-w-0 flex-1 truncate font-bold">{r.nickname}</span>
                <span className="w-14 text-right text-lg font-bold">{r.count}杯</span>
                <button
                  disabled={busy === r.id}
                  onClick={() => change(r.id, r.nickname, -1)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 disabled:opacity-50"
                >
                  −1
                </button>
                <button disabled={busy === r.id} onClick={() => change(r.id, r.nickname, 1)} className="rounded-lg bg-rose-500 px-4 py-2 font-bold text-white disabled:opacity-50">
                  ＋1
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
