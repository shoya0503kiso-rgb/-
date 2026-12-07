import "server-only";
import { prisma } from "./db";
import { getRankTiers, rankFor } from "./settings";

export type GameKind = "darts" | "poker";
export const GAME_LABEL: Record<GameKind, string> = { darts: "ダーツ", poker: "ポーカー" };
export const isGameKind = (s: string): s is GameKind => s === "darts" || s === "poker";

export interface RankingRow {
  rank: number;
  memberId: string;
  nickname: string;
  value: number;
  /** 来店ランクの段（0 = 一番下）。名前の横のとらんぷちゃんに使う */
  level: number;
}

/** 同点は同じ順位（1, 1, 3 …） */
function toRows(totals: Map<string, number>, { names, levels }: Awaited<ReturnType<typeof nicknames>>): RankingRow[] {
  // 同点はニックネーム順（表示順を毎回同じにする）
  const sorted = [...totals.entries()]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1] || (names.get(a[0]) ?? "").localeCompare(names.get(b[0]) ?? "", "ja"));
  let prev = Number.NaN;
  let rank = 0;
  return sorted.map(([memberId, value], i) => {
    if (value !== prev) rank = i + 1;
    prev = value;
    return { rank, memberId, nickname: names.get(memberId) ?? "（退会）", value, level: levels.get(memberId) ?? 0 };
  });
}

/** 退会していない会員のニックネームと来店ランクの段 */
async function nicknames(ids: string[]) {
  const [ms, tiers] = await Promise.all([
    prisma.member.findMany({ where: { id: { in: ids }, active: true }, select: { id: true, nickname: true, visitCount: true } }),
    getRankTiers(),
  ]);
  return {
    names: new Map(ms.map((m) => [m.id, m.nickname])),
    levels: new Map(ms.map((m) => [m.id, rankFor(m.visitCount, tiers).level])),
  };
}

/** ランキングの決め方（画面の説明にも使う） */
export const GAME_RULE: Record<GameKind, { label: string; unit: string }> = {
  darts: { label: "いちばん良かった1回の点数", unit: "点" },
  poker: { label: "合計点", unit: "点" },
};

/**
 * ダーツ・ポーカーのランキング。month = "YYYY-MM" または "all"（通算）。
 * ダーツ＝期間中のベストスコア（いちばん良かった1回）、ポーカー＝期間中の合計点
 */
export async function gameRanking(game: GameKind, month: string) {
  const entries = await prisma.matchEntry.findMany({
    where: { match: { game, ...(month === "all" ? {} : { date: { startsWith: month } }) } },
    select: { memberId: true, score: true },
  });
  const totals = new Map<string, number>();
  for (const e of entries) {
    const cur = totals.get(e.memberId) ?? 0;
    totals.set(e.memberId, game === "darts" ? Math.max(cur, e.score) : cur + e.score);
  }
  const names = await nicknames([...totals.keys()]);
  return toRows(new Map([...totals].filter(([id]) => names.names.has(id))), names);
}

/** サブマリン：その月の杯数（毎月リセット） */
export async function submarineRanking(month: string) {
  const logs = await prisma.submarineLog.groupBy({ by: ["memberId"], where: { month }, _sum: { delta: true } });
  const totals = new Map(logs.map((l) => [l.memberId, l._sum.delta ?? 0]));
  const names = await nicknames([...totals.keys()]);
  return toRows(new Map([...totals].filter(([id]) => names.names.has(id))), names);
}

export async function myRankings(memberId: string, month: string) {
  const [darts, poker, submarine] = await Promise.all([gameRanking("darts", month), gameRanking("poker", month), submarineRanking(month)]);
  const find = (rows: RankingRow[]) => {
    const r = rows.find((x) => x.memberId === memberId);
    return r ? { rank: r.rank, value: r.value, of: rows.length } : null;
  };
  return { darts: find(darts), poker: find(poker), submarine: find(submarine) };
}

/** なでなで：なでた回数。month = "YYYY-MM"（その月）または "all"（通算） */
export async function mochiRanking(month: string) {
  let totals: Map<string, number>;
  if (month === "all") {
    const ms = await prisma.member.findMany({ where: { active: true, mochiTotal: { gt: 0 } }, select: { id: true, mochiTotal: true } });
    totals = new Map(ms.map((m) => [m.id, m.mochiTotal]));
  } else {
    const days = await prisma.mochiDaily.groupBy({ by: ["memberId"], where: { businessDate: { startsWith: month } }, _sum: { taps: true } });
    totals = new Map(days.map((d) => [d.memberId, d._sum.taps ?? 0]));
  }
  const names = await nicknames([...totals.keys()]);
  return toRows(new Map([...totals].filter(([id]) => names.names.has(id))), names);
}
