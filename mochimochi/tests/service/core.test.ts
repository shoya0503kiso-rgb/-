import { beforeEach, describe, expect, it } from "vitest";
import { addSubmarine, adjustPoints, deleteMatch, handleRedemption, recordScore, redeem } from "@/server/admin-ops";
import { checkIn, checkinCode } from "@/server/checkin";
import { prisma } from "@/server/db";
import { verifyLineIdToken } from "@/server/line";
import { recordTaps } from "@/server/mochi";
import { gameRanking, mochiRanking, myRankings, submarineRanking } from "@/server/rankings";
import { getSettings } from "@/server/settings";
import { jst, makeMember, resetDb } from "../helpers";

const NIGHT = jst("2026-10-30 22:00"); // 営業日 2026-10-30
const LATE = jst("2026-10-31 11:00"); // 昼12時の切替前なので同じ営業日
const NEXT = jst("2026-10-31 20:00"); // 営業日 2026-10-31

async function balance(id: string) {
  const m = await prisma.member.findUniqueOrThrow({ where: { id } });
  const sum = await prisma.pointTransaction.aggregate({ where: { memberId: id }, _sum: { amount: true } });
  // 残高と履歴の合計は常に一致する
  expect(sum._sum.amount ?? 0).toBe(m.points);
  return m.points;
}

beforeEach(async () => {
  await resetDb();
  await getSettings(); // 初期値（ランク・順位ポイント・交換メニュー）も入る
});

describe("QRチェックイン", () => {
  it("お店のコードで来店記録・スタンプ・ポイント。1営業日1回まで", async () => {
    const m = await makeMember();
    const s = await getSettings();
    const r = await checkIn(m.id, checkinCode(s.qrSalt), null, NIGHT);
    expect(r).toMatchObject({ points: 10, stampCount: 1, visitCount: 1, cardCompleted: false });
    await expect(checkIn(m.id, checkinCode(s.qrSalt), null, LATE)).rejects.toThrow("チェックイン済み");
    // QRはずっと同じ。次の営業日も同じQRでチェックインできる
    await checkIn(m.id, checkinCode(s.qrSalt), null, NEXT);
    expect(await balance(m.id)).toBe(20);
  });

  it("QRを作り直すと前のコードは使えない", async () => {
    const m = await makeMember();
    const old = checkinCode("1");
    await prisma.storeSetting.update({ where: { id: 1 }, data: { qrSalt: "new" } });
    await expect(checkIn(m.id, old, null, NIGHT)).rejects.toThrow("使えません");
  });

  it("スタンプカード達成でボーナス・ランクアップ", async () => {
    const m = await makeMember("常連", { stampCount: 9, visitCount: 14 });
    const s = await getSettings();
    const r = await checkIn(m.id, checkinCode(s.qrSalt), null, NIGHT);
    expect(r).toMatchObject({ cardCompleted: true, cardBonus: 100, stampCount: 10, rankName: "しらたま", rankUp: true });
    const after = await prisma.member.findUniqueOrThrow({ where: { id: m.id } });
    expect([after.stampCount, after.completedCards]).toEqual([0, 1]);
    expect(await balance(m.id)).toBe(110);
  });

  it("ポイント倍率デー（◯倍・来店◯pt）", async () => {
    const a = await makeMember("A");
    const s = await getSettings();
    await prisma.pointDay.create({ data: { date: "2026-10-30", mode: "multiply", value: 3 } });
    expect((await checkIn(a.id, checkinCode(s.qrSalt), null, NIGHT)).points).toBe(30);
    await prisma.pointDay.create({ data: { date: "2026-10-31", mode: "fixed", value: 7 } });
    expect((await checkIn(a.id, checkinCode(s.qrSalt), null, NEXT)).points).toBe(7);
  });

  it("位置情報チェック", async () => {
    const m = await makeMember();
    await prisma.storeSetting.update({ where: { id: 1 }, data: { geoEnabled: true, geoLat: 35.6812, geoLng: 139.7671, geoRadiusM: 300 } });
    const code = checkinCode("1");
    await expect(checkIn(m.id, code, null, NIGHT)).rejects.toThrow("位置情報");
    await expect(checkIn(m.id, code, { lat: 35.6751, lng: 139.763 }, NIGHT)).rejects.toThrow("お店の近く");
    await expect(checkIn(m.id, code, { lat: 35.6813, lng: 139.7672 }, NIGHT)).resolves.toMatchObject({ points: 10 });
  });
});

describe("もちもち連打", () => {
  it("タップ数を記録し、1日の当選上限を超えない", async () => {
    const m = await makeMember();
    await prisma.storeSetting.update({ where: { id: 1 }, data: { mochiWinOdds: 1, mochiWinPoints: 50, mochiDailyWinLimit: 1 } });
    const r1 = await recordTaps(m.id, 10, NIGHT, () => 0);
    expect(r1).toMatchObject({ accepted: 10, won: true, points: 50, total: 10, todayWins: 1 });
    const r2 = await recordTaps(m.id, 10, new Date(NIGHT.getTime() + 5000), () => 0);
    expect(r2).toMatchObject({ accepted: 10, won: false, total: 20 });
    // 翌営業日はまた当たる
    const r3 = await recordTaps(m.id, 5, NEXT, () => 0);
    expect(r3.won).toBe(true);
    expect(await balance(m.id)).toBe(100);
  });

  it("連打ツール対策：経過時間に対して多すぎるタップは受け付けない", async () => {
    const m = await makeMember();
    await recordTaps(m.id, 10, NIGHT, () => 0.99);
    const r = await recordTaps(m.id, 100, new Date(NIGHT.getTime() + 1000), () => 0.99);
    expect(r.accepted).toBeLessThanOrEqual(25);
    const big = await recordTaps(m.id, 5000, new Date(NIGHT.getTime() + 60_000), () => 0.99);
    expect(big.accepted).toBe(100);
  });

  it("同時に送られても速度制限をすり抜けない", async () => {
    const m = await makeMember();
    await recordTaps(m.id, 1, NIGHT, () => 0.99);
    const at = new Date(NIGHT.getTime() + 2000); // 2秒 → 最大40回
    const rs = await Promise.all([1, 2, 3, 4].map(() => recordTaps(m.id, 40, at, () => 0.99)));
    expect(rs.reduce((a, r) => a + r.accepted, 0)).toBeLessThanOrEqual(40);
    const day = await prisma.mochiDaily.findFirstOrThrow({ where: { memberId: m.id } });
    expect(day.taps).toBe(1 + rs.reduce((a, r) => a + r.accepted, 0));
  });
});

describe("ランキング・点数入力", () => {
  it("ダーツは月のベスト、ポーカーは月の合計。同点は同順位・取り消し", async () => {
    const [a, b, c] = await Promise.all([makeMember("A"), makeMember("B"), makeMember("C")]);
    const a1 = await recordScore({ game: "darts", date: "2026-10-30", memberId: a.id, score: 500 }, "admin");
    await recordScore({ game: "darts", date: "2026-10-31", memberId: a.id, score: 650 }, "admin");
    await recordScore({ game: "darts", date: "2026-10-31", memberId: b.id, score: 650 }, "admin");
    await recordScore({ game: "darts", date: "2026-10-31", memberId: c.id, score: 300 }, "admin");
    await recordScore({ game: "darts", date: "2026-11-01", memberId: c.id, score: 900 }, "admin");
    const oct = await gameRanking("darts", "2026-10");
    expect(oct.map((r) => [r.nickname, r.rank, r.value])).toEqual([
      ["A", 1, 650],
      ["B", 1, 650],
      ["C", 3, 300],
    ]);
    expect((await gameRanking("darts", "all")).find((r) => r.nickname === "C")?.value).toBe(900);
    // ポーカーは合計
    await recordScore({ game: "poker", date: "2026-10-30", memberId: a.id, score: 120 }, "admin");
    await recordScore({ game: "poker", date: "2026-10-31", memberId: a.id, score: 80 }, "admin");
    await recordScore({ game: "poker", date: "2026-10-31", memberId: b.id, score: 150 }, "admin");
    expect((await gameRanking("poker", "2026-10")).map((r) => [r.nickname, r.value])).toEqual([
      ["A", 200],
      ["B", 150],
    ]);
    // 点数だけではポイントは付かない
    expect(await balance(a.id)).toBe(0);
    // 取り消すとランキングからも消える
    await deleteMatch(a1.id, "admin", NIGHT);
    expect((await gameRanking("darts", "2026-10")).find((r) => r.nickname === "A")?.value).toBe(650);
  });

  it("もちもちポイントは手入力した分だけ付く。取り消すと戻る。使ってしまっていたら取り消せない", async () => {
    const a = await makeMember("A");
    const m1 = await recordScore({ game: "poker", date: "2026-10-30", memberId: a.id, score: 300, points: 100, note: "金曜トーナメント" }, "admin");
    expect(await balance(a.id)).toBe(100);
    await adjustPoints(a.id, -60, "テスト", "admin", NIGHT);
    await expect(deleteMatch(m1.id, "admin", NIGHT)).rejects.toThrow("取り消せません");
    await adjustPoints(a.id, 60, "テスト", "admin", NIGHT);
    await deleteMatch(m1.id, "admin", NIGHT);
    expect(await balance(a.id)).toBe(0);
  });

  it("点数・日付・会員がおかしいと登録しない", async () => {
    const a = await makeMember("A");
    await expect(recordScore({ game: "darts", date: "2026-10-30", memberId: a.id, score: -1 }, "x")).rejects.toThrow("点数");
    await expect(recordScore({ game: "darts", date: "2026-10-30", memberId: a.id, score: 1.5 }, "x")).rejects.toThrow("点数");
    await expect(recordScore({ game: "darts", date: "2026-13-01", memberId: a.id, score: 1 }, "x")).rejects.toThrow("日付");
    await expect(recordScore({ game: "darts", date: "2026-10-30", memberId: "nope", score: 1 }, "x")).rejects.toThrow("会員");
  });

  it("サブマリンは月ごと。0杯からは減らせない", async () => {
    const [a, b] = await Promise.all([makeMember("A"), makeMember("B")]);
    await addSubmarine(a.id, 1, "admin", NIGHT);
    await addSubmarine(a.id, 1, "admin", LATE);
    await addSubmarine(b.id, 1, "admin", NIGHT);
    await addSubmarine(b.id, -1, "admin", NIGHT);
    await expect(addSubmarine(b.id, -1, "admin", NIGHT)).rejects.toThrow("杯数は0");
    // 11/1 の営業日 → 11月に数える
    await addSubmarine(b.id, 1, "admin", jst("2026-11-01 21:00"));
    expect((await submarineRanking("2026-10")).map((r) => [r.nickname, r.value])).toEqual([["A", 2]]);
    expect((await submarineRanking("2026-11")).map((r) => [r.nickname, r.value])).toEqual([["B", 1]]);
    expect((await myRankings(a.id, "2026-10")).submarine).toEqual({ rank: 1, value: 2, of: 1 });
  });
});

describe("ランキングの公開", () => {
  it("1つずつオン・オフできる", async () => {
    const { setRankingVisible } = await import("@/server/settings-update");
    const { visibleRankings } = await import("@/server/settings");
    expect(visibleRankings(await getSettings())).toEqual({ darts: true, poker: true, submarine: true });
    await setRankingVisible("poker", false);
    await setRankingVisible("submarine", false);
    expect(visibleRankings(await getSettings())).toEqual({ darts: true, poker: false, submarine: false });
    await setRankingVisible("submarine", true);
    expect(visibleRankings(await getSettings())).toEqual({ darts: true, poker: false, submarine: true });
    await expect(setRankingVisible("bingo", false)).rejects.toThrow("不正");
    await expect(setRankingVisible("constructor", false)).rejects.toThrow("不正");
  });
});

describe("ポイント", () => {
  it("手動の付与・減算（残高はマイナスにしない）", async () => {
    const a = await makeMember();
    await adjustPoints(a.id, 50, "誕生日", "admin", NIGHT);
    await expect(adjustPoints(a.id, -51, "ミス", "admin", NIGHT)).rejects.toThrow("足りません");
    await expect(adjustPoints(a.id, 10, " ", "admin", NIGHT)).rejects.toThrow("理由");
    await adjustPoints(a.id, -50, "ミス", "admin", NIGHT);
    expect(await balance(a.id)).toBe(0);
  });

  it("交換 → 提供済み / 取消でポイントを戻す（二重処理しない）", async () => {
    const a = await makeMember("A", {});
    await adjustPoints(a.id, 1000, "テスト", "admin", NIGHT);
    const reward = await prisma.reward.findFirstOrThrow({ orderBy: { cost: "asc" } });
    const r1 = await redeem(a.id, reward.id, NIGHT);
    const r2 = await redeem(a.id, reward.id, NIGHT);
    expect(await balance(a.id)).toBe(1000 - reward.cost * 2);
    await handleRedemption(r1.id, "done", "admin", NIGHT);
    await handleRedemption(r2.id, "cancel", "admin", NIGHT);
    await expect(handleRedemption(r2.id, "cancel", "admin", NIGHT)).rejects.toThrow("処理済み");
    expect(await balance(a.id)).toBe(1000 - reward.cost);
    await adjustPoints(a.id, -(1000 - reward.cost), "テスト", "admin", NIGHT);
    await expect(redeem(a.id, reward.id, NIGHT)).rejects.toThrow("足りません");
  });
});

describe("LINE ログイン（IDトークン検証）", () => {
  it("LINE のサーバーで検証してユーザーIDを得る", async () => {
    process.env.LINE_LOGIN_CHANNEL_ID = "12345";
    const calls: string[] = [];
    const fake = (async (_url: string, init: RequestInit) => {
      calls.push(String(init.body));
      return new Response(JSON.stringify({ sub: "U123", name: "もち太" }), { status: 200 });
    }) as unknown as typeof fetch;
    await expect(verifyLineIdToken("tok", fake)).resolves.toEqual({ userId: "U123", name: "もち太" });
    expect(calls[0]).toContain("client_id=12345");
    const bad = (async () => new Response("{}", { status: 400 })) as unknown as typeof fetch;
    await expect(verifyLineIdToken("tok", bad)).rejects.toThrow("確認できません");
    delete process.env.LINE_LOGIN_CHANNEL_ID;
  });
});

describe("なでなでランキング", () => {
  it("今月はその月になでた回数、通算は累計。多い順で、0回の人と退会した人は出ない", async () => {
    const a = await makeMember("あ");
    const b = await makeMember("い");
    const c = await makeMember("う");
    const gone = await makeMember("え");
    const never = () => 1; // 起きない
    await recordTaps(a.id, 30, jst("2026-10-30 22:00"), never); // 10月
    await recordTaps(b.id, 50, jst("2026-11-02 22:00"), never); // 11月
    await recordTaps(a.id, 20, jst("2026-11-03 22:00"), never); // 11月
    await recordTaps(gone.id, 99, jst("2026-11-03 22:00"), never);
    await prisma.member.update({ where: { id: gone.id }, data: { active: false } });

    const nov = await mochiRanking("2026-11");
    expect(nov.map((r) => [r.nickname, r.value, r.rank])).toEqual([
      ["い", 50, 1],
      ["あ", 20, 2],
    ]);
    const all = await mochiRanking("all");
    // 同じ回数なら同じ順位（並びはニックネーム順）
    expect(all.map((r) => [r.nickname, r.value])).toEqual([
      ["あ", 50],
      ["い", 50],
    ]);
    expect(all.every((r) => r.rank === 1)).toBe(true);
    expect(all.find((r) => r.memberId === c.id)).toBeUndefined();
  });
});
