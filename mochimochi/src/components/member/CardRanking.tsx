import { cx } from "@/components/ui";
import { rankTheme } from "@/lib/rank-theme";
import type { RankingRow } from "@/server/rankings";

// 会員画面のランキング：ポーカー台のみどりの上に、順位をトランプの数字で並べる。
// 1位＝A♥、2位＝2♠、3位＝3♦。4位からは小さいカード（4♣ 5♥ 6♠ 7♦ …）。
// 名前の横には、その人の来店ランク（おこめ〜かがみもち）のとらんぷちゃんを出す

const SUITS = ["♣", "♥", "♠", "♦"] as const;
const PODIUM_SUIT: Record<number, string> = { 1: "♥", 2: "♠", 3: "♦" };
const isRed = (s: string) => s === "♥" || s === "♦";
const face = (rank: number) => (rank === 1 ? "A" : String(rank));
const suitOf = (rank: number) => PODIUM_SUIT[rank] ?? SUITS[(rank - 4 + 400) % 4];

function Corner({ rank, flip }: { rank: number; flip?: boolean }) {
  const s = suitOf(rank);
  return (
    <span
      className={cx(
        "absolute text-center text-sm leading-none font-extrabold",
        flip ? "right-1.5 bottom-1 rotate-180" : "top-1 left-1.5",
        isRed(s) ? "text-[#e0244f]" : "text-neutral-900",
      )}
    >
      {face(rank)}
      <br />
      {s}
    </span>
  );
}

function Avatar({ level, className }: { level: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={rankTheme(level).img} alt="" className={cx("object-contain", className)} />;
}

export function CardRanking({
  title,
  art,
  rows,
  unit,
  me,
  rule,
  limit = 50,
}: {
  title: string;
  /** 見出しの絵（白背景） */
  art?: string;
  rows: RankingRow[];
  unit: string;
  /** 自分の会員ID。順位を上に出して、一覧で色を付ける */
  me?: string;
  /** 下に出す、何で競うかの説明 */
  rule?: string;
  limit?: number;
}) {
  const mine = me ? rows.find((r) => r.memberId === me) : undefined;
  const top = rows.filter((r) => r.rank <= 3).slice(0, 3);
  const rest = rows.slice(top.length, top.length + limit);
  // 2位・1位・3位の順に並べて、まん中を1位にする
  const podium = [top[1], top[0], top[2]];

  return (
    <section className="overflow-hidden rounded-3xl bg-[radial-gradient(#2a8a60_30%,#1b5a3e_100%)] px-3 pt-4 pb-5 text-white shadow-md ring-4 ring-[#14472f]">
      <h2 className="mb-3 text-center text-lg font-extrabold tracking-wide">
        ♠ {title} <span className="text-[#ffd76a]">RANKING</span> ♥
      </h2>
      {art && (
        <div className="overflow-hidden rounded-2xl bg-white ring-[3px] ring-[#ffd76a]">
          {/* 絵は白い背景なので、切らずに全部見せる */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={art} alt="" className="mx-auto max-h-48 w-full object-contain" />
        </div>
      )}

      {me && (
        <p className="my-3 rounded-2xl border-2 border-dashed border-[#ffd76a] px-3 py-2 text-center text-sm font-bold">
          {mine ? (
            <>
              あなたは <b className="text-2xl text-[#ffd76a]">{mine.rank}</b> 位（{mine.value.toLocaleString()}
              {unit}）
            </>
          ) : (
            <span className="text-white/80">あなたはまだ記録がありません</span>
          )}
        </p>
      )}

      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-white/80">まだ記録がありません</p>
      ) : (
        <>
          <ol className="mt-5 mb-4 grid grid-cols-3 items-end gap-2">
            {podium.map((r, i) =>
              r ? (
                <li
                  key={r.memberId}
                  className={cx(
                    "relative flex aspect-[5/7] flex-col justify-center rounded-lg bg-[#fffdf7] px-1.5 pt-5 pb-2 text-center text-neutral-900 shadow-[0_4px_0_rgba(0,0,0,.25)]",
                    i === 1 ? "-translate-y-3 ring-[3px] ring-[#ffd76a]" : i === 0 ? "-rotate-[5deg]" : "rotate-[5deg]",
                    r.memberId === me && "outline-[3px] outline-offset-2 outline-[#ffd76a]",
                  )}
                >
                  <Corner rank={r.rank} />
                  <Corner rank={r.rank} flip />
                  <Avatar level={r.level} className="mx-auto w-3/5" />
                  <span className="mt-0.5 truncate text-xs font-extrabold">{r.nickname}</span>
                  <span className={cx("text-[15px] font-extrabold whitespace-nowrap tabular-nums", isRed(suitOf(r.rank)) && "text-[#e0244f]")}>
                    {r.value.toLocaleString()}
                    {unit}
                  </span>
                </li>
              ) : (
                <li key={i} />
              ),
            )}
          </ol>
          {rest.length > 0 && (
            <ol className="space-y-1.5">
              {rest.map((r) => {
                const s = suitOf(r.rank);
                return (
                  <li
                    key={r.memberId}
                    className={cx(
                      "flex items-center gap-2 rounded-lg py-1.5 pr-3 pl-1.5 text-neutral-900 shadow-[0_2px_0_rgba(0,0,0,.25)]",
                      r.memberId === me ? "bg-[#ffd76a]" : "bg-[#fffdf7]",
                    )}
                  >
                    {/* 順位の小さいトランプ */}
                    <span
                      className={cx(
                        "flex h-10 w-[30px] shrink-0 flex-col items-center justify-center rounded-[5px] border-[1.5px] border-[#cfc8b8] bg-white text-[15px] leading-none font-extrabold",
                        isRed(s) ? "text-[#e0244f]" : "text-neutral-900",
                      )}
                    >
                      {face(r.rank)}
                      <span className="mt-0.5 text-[13px]">{s}</span>
                    </span>
                    <Avatar level={r.level} className="h-7 w-7 shrink-0" />
                    <span className="min-w-0 flex-1 truncate font-bold">{r.nickname}</span>
                    <span className="shrink-0 font-extrabold whitespace-nowrap tabular-nums">
                      {r.value.toLocaleString()}
                      {unit}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </>
      )}
      {rule && <p className="mt-3 text-center text-[13px] text-[#cfe9dc]">{rule}</p>}
    </section>
  );
}
