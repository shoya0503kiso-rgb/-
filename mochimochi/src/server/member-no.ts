import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { UserError } from "./errors";

// 会員番号は「自動でつけた番号の一番大きいもの + 1」。同時に登録されて番号がぶつかったら、取り直す。
// お店が手で決めた番号（2222 など）は続きには数えず、自動でつけるときはその番号を飛ばす

const isMemberNoClash = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && String(e.meta?.target ?? "").includes("memberNo");

async function nextNo() {
  const r = await prisma.member.aggregate({ where: { memberNoManual: false }, _max: { memberNo: true } });
  let n = (r._max.memberNo ?? 0) + 1;
  // 手で決めた番号とぶつかるときは、空いている番号まで進める
  const taken = new Set(
    (await prisma.member.findMany({ where: { memberNoManual: true, memberNo: { gte: n } }, select: { memberNo: true } })).map((m) => m.memberNo),
  );
  while (taken.has(n)) n++;
  return n;
}

export const MEMBER_NO_MAX = 9999;

/** お店が会員番号を手で決める（2222 など）。ほかの人が使っている番号にはできない */
export async function setMemberNo(memberId: string, no: number) {
  if (!Number.isInteger(no) || no < 1 || no > MEMBER_NO_MAX) throw new UserError(`会員番号は 1〜${MEMBER_NO_MAX} の数字で入れてください`);
  const other = await prisma.member.findFirst({ where: { memberNo: no, NOT: { id: memberId } }, select: { nickname: true } });
  if (other) throw new UserError(`No.${String(no).padStart(4, "0")} は「${other.nickname}」さんが使っています`);
  try {
    return await prisma.member.update({ where: { id: memberId }, data: { memberNo: no, memberNoManual: true } });
  } catch (e) {
    if (isMemberNoClash(e)) throw new UserError("その番号は、ちょうどほかの人に使われました。別の番号にしてください");
    throw e;
  }
}

/** 会員を作る（会員番号を自動でつける） */
export async function createMember(data: Omit<Prisma.MemberCreateInput, "memberNo">) {
  // 前からいる会員に番号がまだなければ、先にその人たちへ（新しい人が古い人より小さい番号にならないように）
  await ensureMemberNos();
  for (let i = 0; ; i++) {
    try {
      return await prisma.member.create({ data: { ...data, memberNo: await nextNo() } });
    } catch (e) {
      if (!isMemberNoClash(e) || i >= 9) throw e;
    }
  }
}

/** 番号がまだない会員（この機能より前に登録した人）に、登録した順で番号をつける */
export async function ensureMemberNos() {
  const missing = await prisma.member.findMany({ where: { memberNo: null }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true } });
  for (const m of missing) {
    for (let i = 0; ; i++) {
      try {
        await prisma.member.updateMany({ where: { id: m.id, memberNo: null }, data: { memberNo: await nextNo() } });
        break;
      } catch (e) {
        if (!isMemberNoClash(e) || i >= 9) throw e;
      }
    }
  }
  return missing.length;
}
