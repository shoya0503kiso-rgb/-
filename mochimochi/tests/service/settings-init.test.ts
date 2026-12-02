import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_RANKS, DEFAULT_REWARDS } from "@/lib/defaults";
import { prisma } from "@/server/db";
import { getRankTiers, getSettings, rankFor } from "@/server/settings";
import { resetDb } from "../helpers";

beforeEach(resetDb);

describe("初期設定", () => {
  it("最初に同時に何本も開かれても、ランクと交換メニューの初期値は1回分だけ入る", async () => {
    await Promise.all(Array.from({ length: 6 }, () => getSettings()));
    expect(await prisma.rankTier.count()).toBe(DEFAULT_RANKS.length);
    expect(await prisma.reward.count()).toBe(DEFAULT_REWARDS.length);
  });

  it("前の版で重なって入ったランクは、読むときに1つずつに直る（来店0回はおこめの見た目）", async () => {
    await getSettings();
    await prisma.rankTier.createMany({ data: [...DEFAULT_RANKS, ...DEFAULT_RANKS, ...DEFAULT_RANKS] });
    await prisma.reward.createMany({ data: [...DEFAULT_REWARDS, { name: "お店が足したもの", cost: 50, sortOrder: 9 }] });
    const tiers = await getRankTiers();
    expect(tiers.map((t) => t.name)).toEqual(DEFAULT_RANKS.map((r) => r.name));
    expect(rankFor(0, tiers)).toMatchObject({ level: 0, current: { name: "おこめ" } });
    expect(await prisma.rankTier.count()).toBe(DEFAULT_RANKS.length);
    expect(await prisma.reward.count()).toBe(DEFAULT_REWARDS.length + 1);
  });
});
