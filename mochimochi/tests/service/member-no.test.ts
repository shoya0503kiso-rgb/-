import { beforeEach, describe, expect, it } from "vitest";
import { formatMemberNo, parseMemberNo } from "@/lib/member-no";
import { searchMembers } from "@/server/admin-ops";
import { prisma } from "@/server/db";
import { createMember, ensureMemberNos, setMemberNo } from "@/server/member-no";
import { makeMember, resetDb } from "../helpers";

beforeEach(resetDb);

describe("会員番号", () => {
  it("登録した順に 1, 2, 3 … と自動でつく（同時に登録してもぶつからない）", async () => {
    const a = await createMember({ nickname: "A" });
    const b = await createMember({ nickname: "B" });
    expect([a.memberNo, b.memberNo]).toEqual([1, 2]);
    const many = await Promise.all(Array.from({ length: 5 }, (_, i) => createMember({ nickname: `C${i}` })));
    expect(many.map((m) => m.memberNo).sort((x, y) => x! - y!)).toEqual([3, 4, 5, 6, 7]);
  });

  it("前からいる会員には、登録した順に番号をつける（新しい人より先に）", async () => {
    const old1 = await makeMember("古い1", { createdAt: new Date("2026-01-01") });
    const old2 = await makeMember("古い2", { createdAt: new Date("2026-02-01") });
    const no = async (id: string) => (await prisma.member.findUniqueOrThrow({ where: { id } })).memberNo;
    const first = await createMember({ nickname: "新しい1" });
    expect([await no(old1.id), await no(old2.id), first.memberNo]).toEqual([1, 2, 3]);
    expect(await ensureMemberNos()).toBe(0);
    const old3 = await makeMember("古い3", { createdAt: new Date("2026-03-01") });
    const fresh = await createMember({ nickname: "新しい2" });
    expect([await no(old3.id), fresh.memberNo]).toEqual([4, 5]);
  });

  it("番号の見せ方と、番号での検索", async () => {
    expect(formatMemberNo(12)).toBe("No.0012");
    expect(formatMemberNo(12345)).toBe("No.12345");
    expect([parseMemberNo("No.12"), parseMemberNo("0012"), parseMemberNo("12"), parseMemberNo("もっちー")]).toEqual([12, 12, 12, null]);
    await createMember({ nickname: "A" });
    const b = await createMember({ nickname: "B" });
    expect((await searchMembers("no.2")).map((m) => m.id)).toEqual([b.id]);
  });
});

describe("会員番号を手で決める", () => {
  it("好きな番号にできる。自動の番号はその続きにならず、手で決めた番号は飛ばす", async () => {
    const a = await createMember({ nickname: "A" });
    const uno = await createMember({ nickname: "宇野" });
    await setMemberNo(uno.id, 2222);
    expect((await prisma.member.findUniqueOrThrow({ where: { id: uno.id } })).memberNo).toBe(2222);
    // 次の人は 2223 ではなく、自動の続き（A=1 の次）
    const b = await createMember({ nickname: "B" });
    expect(b.memberNo).toBe(2);
    // 手で決めた番号に自動の番号が追いついたら飛ばす
    await setMemberNo(a.id, 3);
    const c = await createMember({ nickname: "C" });
    expect(c.memberNo).toBe(4);
  });

  it("ほかの人が使っている番号・範囲外の番号にはできない", async () => {
    const a = await createMember({ nickname: "A" });
    const b = await createMember({ nickname: "B" });
    await expect(setMemberNo(b.id, a.memberNo!)).rejects.toThrow("「A」さんが使っています");
    await expect(setMemberNo(b.id, 0)).rejects.toThrow("1〜9999");
    await expect(setMemberNo(b.id, 10000)).rejects.toThrow("1〜9999");
    await expect(setMemberNo(b.id, 1.5)).rejects.toThrow("1〜9999");
    // 自分の今の番号に決め直すのはできる
    await expect(setMemberNo(b.id, b.memberNo!)).resolves.toBeTruthy();
  });
});
