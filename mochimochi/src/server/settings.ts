import "server-only";
import { randomBytes } from "node:crypto";
import { DEFAULT_PLACE_POINTS, DEFAULT_RANKS, DEFAULT_REWARDS } from "@/lib/defaults";
import { businessDate } from "@/lib/time";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";

export type Settings = Awaited<ReturnType<typeof getSettings>>;

/** 店舗設定（無ければ初期値で作り、ランク・順位ポイント・交換メニューの仮の値も入れる） */
export async function getSettings() {
  let s = await prisma.storeSetting.findUnique({ where: { id: 1 } });
  if (!s) {
    // 最初の1回だけ、設定を作った人が初期値（ランクなど）を入れる。
    // 同時に何本も開かれたとき、全員が初期値を入れて重複しないようにする
    try {
      s = await prisma.storeSetting.create({ data: { id: 1 } });
      await ensureDefaults();
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
      s = await prisma.storeSetting.findUniqueOrThrow({ where: { id: 1 } });
    }
  }
  if (!s.qrDisplayKey) {
    return prisma.storeSetting.update({ where: { id: 1 }, data: { qrDisplayKey: randomBytes(18).toString("base64url") } });
  }
  return s;
}

/** 表示用（ロゴ・音声の本体は重いので除く） */
export async function getBrand() {
  const s = await getSettings();
  return {
    storeName: s.storeName,
    storeSubName: s.storeSubName,
    pointName: s.pointName,
    characterName: s.characterName,
    mochiWord: s.mochiWord,
    hasLogo: !!s.logoData,
    hasSound: !!s.mochiSoundData,
    logoUrl: `/brand/logo?v=${s.brandVersion}`,
    soundUrl: s.mochiSoundData ? `/brand/sound?v=${s.brandVersion}` : null,
  };
}

export type Brand = Awaited<ReturnType<typeof getBrand>>;

export type RankingKind = "darts" | "poker" | "submarine";
export const RANKING_KINDS: RankingKind[] = ["darts", "poker", "submarine"];

/** お客さんに見せるランキング */
export function visibleRankings(s: { rankingDartsEnabled: boolean; rankingPokerEnabled: boolean; rankingSubmarineEnabled: boolean }) {
  return { darts: s.rankingDartsEnabled, poker: s.rankingPokerEnabled, submarine: s.rankingSubmarineEnabled };
}

/** 今日の営業日 */
export async function today(now = new Date()) {
  const s = await getSettings();
  return businessDate(now, s.dayChangeHour);
}

/** 来店ランク（来店回数の少ない順） */
export async function getRankTiers() {
  let tiers = await prisma.rankTier.findMany({ orderBy: [{ minVisits: "asc" }, { id: "asc" }] });
  // 初期値を入れる途中で失敗していた場合などに、ランクが1つも無ければここで入れる
  if (tiers.length === 0) {
    await ensureDefaults();
    tiers = await prisma.rankTier.findMany({ orderBy: [{ minVisits: "asc" }, { id: "asc" }] });
  }
  // 前の版で初期値が重なって入っていた場合（同じ来店回数のランクが2つ以上）は、1つを残して消す
  const seen = new Set<number>();
  const extra = tiers.filter((t) => (seen.has(t.minVisits) ? true : (seen.add(t.minVisits), false)));
  if (extra.length) {
    await prisma.rankTier.deleteMany({ where: { id: { in: extra.map((t) => t.id) } } });
    await removeDuplicateDefaultRewards();
  }
  return tiers.filter((t) => !extra.includes(t));
}

/** 初期値の交換メニューが重なって入っていたら、まったく同じものは1つを残して消す（お店が足したものは消さない） */
async function removeDuplicateDefaultRewards() {
  const names = DEFAULT_REWARDS.map((r) => r.name);
  const rows = await prisma.reward.findMany({ where: { name: { in: names } }, orderBy: { id: "asc" } });
  const seen = new Set<string>();
  const extra = rows.filter((r) => {
    const k = `${r.name}|${r.cost}|${r.description}|${r.active}|${r.sortOrder}`;
    return seen.has(k) ? true : (seen.add(k), false);
  });
  if (extra.length) await prisma.reward.deleteMany({ where: { id: { in: extra.map((r) => r.id) } } });
}

export function rankFor(visitCount: number, tiers: { name: string; minVisits: number; color: string }[]) {
  let current = tiers[0] ?? { name: "メンバー", minVisits: 0, color: "#94a3b8" };
  let next: (typeof tiers)[number] | null = null;
  /** 何番目のランクか（0 = 一番下）。ホームのカードの色と絵に使う */
  let level = 0;
  for (const [i, t] of tiers.entries()) {
    if (visitCount >= t.minVisits) {
      current = t;
      level = i;
    } else {
      next = t;
      break;
    }
  }
  return { current, next, toNext: next ? next.minVisits - visitCount : 0, level };
}

export async function ensureDefaults() {
  if ((await prisma.rankTier.count()) === 0) await prisma.rankTier.createMany({ data: DEFAULT_RANKS });
  if ((await prisma.placePointRule.count()) === 0) {
    await prisma.placePointRule.createMany({
      data: Object.entries(DEFAULT_PLACE_POINTS).flatMap(([game, pts]) => pts.map((points, i) => ({ game, place: i + 1, points }))),
    });
  }
  if ((await prisma.reward.count()) === 0) {
    await prisma.reward.createMany({ data: DEFAULT_REWARDS });
  }
}
