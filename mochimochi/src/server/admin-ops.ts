import { parseMemberNo } from "@/lib/member-no";
import "server-only";
import { businessDate, isValidDate, monthOf } from "@/lib/time";
import { prisma } from "./db";
import { UserError } from "./errors";
import { changePoints } from "./points";
import { GAME_LABEL, type GameKind } from "./rankings";
import { getSettings } from "./settings";

async function todayDate(now: Date) {
  const s = await getSettings();
  return businessDate(now, s.dayChangeHour);
}

// ───── 会員 ─────

export async function searchMembers(q: string, take = 50) {
  const query = q.trim();
  const no = parseMemberNo(query);
  return prisma.member.findMany({
    where: query ? { OR: [{ nickname: { contains: query } }, { id: query }, ...(no ? [{ memberNo: no }] : [])] } : {},
    orderBy: query ? [{ memberNo: "asc" }, { nickname: "asc" }] : { updatedAt: "desc" },
    take,
  });
}

/** 手動のポイント付与・減算（理由と担当者を履歴に残す） */
export async function adjustPoints(memberId: string, amount: number, note: string, adminId: string, now = new Date()) {
  if (!Number.isInteger(amount) || amount === 0) throw new UserError("ポイントは0以外の整数で入れてください");
  if (Math.abs(amount) > 1_000_000) throw new UserError("一度に変更できるのは100万ポイントまでです");
  if (!note.trim()) throw new UserError("理由を入れてください");
  const date = await todayDate(now);
  await prisma.$transaction((tx) => changePoints(tx, { memberId, amount, kind: "manual", note: note.trim(), businessDate: date, adminId }));
}

// ───── ダーツ・ポーカーの結果 ─────

/**
 * ダーツ・ポーカーの点数を1人分登録する。
 * ランキングはこの点数で決まる（ダーツ＝その月のいちばん良かった1回、ポーカー＝その月の合計）。
 * もちもちポイントは自動では付けない。points を入れたときだけ、その分を付与する（手入力）
 */
export async function recordScore(
  input: { game: GameKind; date: string; memberId: string; score: number; points?: number; note?: string },
  adminId: string,
) {
  if (!isValidDate(input.date)) throw new UserError("日付を正しく入れてください");
  if (!input.memberId) throw new UserError("会員を選んでください");
  if (!Number.isInteger(input.score) || input.score < 0 || input.score > 9_999_999) throw new UserError("点数は0以上の整数で入れてください");
  const points = input.points ?? 0;
  if (!Number.isInteger(points) || points < 0 || points > 100_000) throw new UserError("ポイントは0以上の整数で入れてください");
  const note = (input.note ?? "").trim().slice(0, 50);
  const member = await prisma.member.findUnique({ where: { id: input.memberId } });
  if (!member) throw new UserError("会員が見つかりません");
  return prisma.$transaction(async (tx) => {
    const match = await tx.match.create({ data: { game: input.game, date: input.date, title: note, adminId } });
    await tx.matchEntry.create({ data: { matchId: match.id, memberId: input.memberId, place: 1, score: input.score, points } });
    if (points > 0) {
      await changePoints(tx, {
        memberId: input.memberId,
        amount: points,
        kind: input.game,
        note: `${GAME_LABEL[input.game]} ${input.score.toLocaleString()}点${note ? `（${note}）` : ""}`,
        businessDate: input.date,
        adminId,
      });
    }
    return match;
  });
}

/** 点数の記録の取り消し（一緒に付与したポイントも戻す） */
export async function deleteMatch(matchId: string, adminId: string, now = new Date()) {
  const date = await todayDate(now);
  await prisma.$transaction(async (tx) => {
    const match = await tx.match.findUnique({ where: { id: matchId }, include: { entries: true } });
    if (!match) throw new UserError("記録が見つかりません");
    for (const e of match.entries) {
      if (e.points === 0) continue;
      await changePoints(tx, {
        memberId: e.memberId,
        amount: -e.points,
        kind: match.game as GameKind,
        note: `${GAME_LABEL[match.game as GameKind]}の点数の取り消し（${match.date}）`,
        businessDate: date,
        adminId,
      }).catch(() => {
        throw new UserError("ポイントを使ってしまった会員がいるため取り消せません。会員画面で手動調整してください");
      });
    }
    await tx.match.delete({ where: { id: matchId } });
  });
}

// ───── サブマリン ─────

export async function addSubmarine(memberId: string, delta: 1 | -1, adminId: string, now = new Date()) {
  const month = monthOf(await todayDate(now));
  if (delta < 0) {
    const sum = await prisma.submarineLog.aggregate({ where: { memberId, month }, _sum: { delta: true } });
    if ((sum._sum.delta ?? 0) <= 0) throw new UserError("今月の杯数は0です");
  }
  await prisma.submarineLog.create({ data: { memberId, month, delta, adminId } });
  const sum = await prisma.submarineLog.aggregate({ where: { memberId, month }, _sum: { delta: true } });
  return { month, count: sum._sum.delta ?? 0 };
}

export async function submarineCounts(month: string) {
  const logs = await prisma.submarineLog.groupBy({ by: ["memberId"], where: { month }, _sum: { delta: true } });
  return new Map(logs.map((l) => [l.memberId, l._sum.delta ?? 0]));
}

// ───── ポイント交換 ─────

export async function redeem(memberId: string, rewardId: string, now = new Date()) {
  const reward = await prisma.reward.findUnique({ where: { id: rewardId } });
  if (!reward || !reward.active) throw new UserError("この交換はいまは利用できません");
  const date = await todayDate(now);
  return prisma.$transaction(async (tx) => {
    await changePoints(tx, { memberId, amount: -reward.cost, kind: "redeem", note: reward.name, businessDate: date });
    return tx.redemption.create({ data: { memberId, rewardName: reward.name, cost: reward.cost } });
  });
}

export async function handleRedemption(id: string, action: "done" | "cancel", adminId: string, now = new Date()) {
  const date = await todayDate(now);
  await prisma.$transaction(async (tx) => {
    const r = await tx.redemption.updateMany({
      where: { id, status: "pending" },
      data: { status: action === "done" ? "done" : "cancelled", handledAt: now, handledBy: adminId },
    });
    if (r.count === 0) throw new UserError("すでに処理済みです");
    if (action === "cancel") {
      const red = await tx.redemption.findUniqueOrThrow({ where: { id } });
      await changePoints(tx, { memberId: red.memberId, amount: red.cost, kind: "refund", note: red.rewardName, businessDate: date, adminId });
    }
  });
}
