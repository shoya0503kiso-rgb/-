"use server";

import { revalidatePath } from "next/cache";
import { deleteMatch, recordScore } from "@/server/admin-ops";
import { adminAction } from "@/server/admin-action";
import { UserError } from "@/server/errors";
import { GAME_LABEL, isGameKind } from "@/server/rankings";

export async function recordScoreAction(input: { game: string; date: string; memberId: string; score: number; points: number; note: string }) {
  return adminAction(async (admin) => {
    if (!isGameKind(String(input.game))) throw new UserError("ダーツかポーカーを選んでください");
    await recordScore(
      {
        game: input.game as "darts" | "poker",
        date: String(input.date),
        memberId: String(input.memberId),
        score: Number(input.score),
        points: Number(input.points || 0),
        note: String(input.note ?? ""),
      },
      admin.adminId,
    );
    revalidatePath("/admin/results");
    revalidatePath("/ranking");
    return { game: GAME_LABEL[input.game as "darts" | "poker"] };
  });
}

export async function deleteMatchAction(matchId: string) {
  return adminAction(async (admin) => {
    await deleteMatch(String(matchId), admin.adminId);
    revalidatePath("/admin/results");
    revalidatePath("/ranking");
  }, "取り消しました");
}
