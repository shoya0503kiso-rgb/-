import { cx } from "@/components/ui";
import type { RankingRow } from "@/server/rankings";

const MEDAL = ["", "🥇", "🥈", "🥉"];
const PODIUM = [
  "",
  "bg-gradient-to-b from-amber-200 to-amber-400 text-amber-950 ring-amber-300",
  "bg-gradient-to-b from-slate-100 to-slate-300 text-slate-800 ring-slate-300",
  "bg-gradient-to-b from-orange-100 to-orange-300 text-orange-950 ring-orange-300",
];

/**
 * ランキングの表。podium にすると、1〜3位を大きく（表彰台）、4位からを一覧で出す。
 * highlightId を渡すと、その人の順位を上に出して、一覧でも色を付ける
 */
export function RankingTable({
  rows,
  unit,
  highlightId,
  limit = 50,
  podium = false,
}: {
  rows: RankingRow[];
  unit: string;
  highlightId?: string;
  limit?: number;
  podium?: boolean;
}) {
  if (rows.length === 0) return <p className="py-8 text-center text-sm text-slate-500">まだ記録がありません</p>;
  const mine = highlightId ? rows.find((r) => r.memberId === highlightId) : undefined;
  const top = podium ? rows.filter((r) => r.rank <= 3).slice(0, 3) : [];
  const rest = (podium ? rows.slice(top.length) : rows).slice(0, limit);
  return (
    <div className="space-y-3">
      {highlightId && (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-center text-sm">
          {mine ? (
            <>
              あなたは <b className="text-2xl text-rose-600">{mine.rank}</b> 位（{mine.value.toLocaleString()}
              {unit}）
            </>
          ) : (
            <span className="text-slate-500">あなたはまだ記録がありません</span>
          )}
        </p>
      )}
      {top.length > 0 && (
        <ol className="grid grid-cols-3 items-end gap-2">
          {/* 2位・1位・3位の順に並べて、表彰台にする */}
          {[top[1], top[0], top[2]].map((r, i) =>
            r ? (
              <li
                key={r.memberId}
                className={cx(
                  "flex flex-col items-center rounded-2xl px-1 py-3 text-center ring-2",
                  PODIUM[r.rank],
                  i === 1 ? "pb-6" : "",
                  r.memberId === highlightId && "outline-2 outline-offset-2 outline-rose-500",
                )}
              >
                <span className={i === 1 ? "text-4xl" : "text-3xl"}>{MEDAL[r.rank]}</span>
                <span className="mt-1 w-full truncate text-sm font-black">{r.nickname}</span>
                <span className={cx("font-black tabular-nums", i === 1 ? "text-2xl" : "text-lg")}>
                  {r.value.toLocaleString()}
                  <span className="ml-0.5 text-xs font-bold opacity-70">{unit}</span>
                </span>
              </li>
            ) : (
              <li key={i} />
            ),
          )}
        </ol>
      )}
      {rest.length > 0 && (
        <ol className="divide-y divide-slate-100">
          {rest.map((r) => (
            <li key={r.memberId} className={cx("flex items-center gap-3 py-2", r.memberId === highlightId && "rounded-lg bg-rose-50 px-2")}>
              <span className="w-10 shrink-0 text-center font-bold text-slate-500">{MEDAL[r.rank] || `${r.rank}`}</span>
              <span className="min-w-0 flex-1 truncate">{r.nickname}</span>
              <span className="shrink-0 font-bold text-slate-800 tabular-nums">
                {r.value.toLocaleString()}
                <span className="ml-0.5 text-xs font-normal text-slate-500">{unit}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
