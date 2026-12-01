import type { MochiVoice } from "@/lib/mochi-voice";
import { requireMember } from "@/server/member-auth";
import { mochiStatus } from "@/server/mochi";
import { getBrand, getSettings } from "@/server/settings";
import { MochiTapper } from "./MochiTapper";

export const dynamic = "force-dynamic";

export default async function MochiPage() {
  const member = await requireMember("/mochi");
  const [brand, s, status] = await Promise.all([getBrand(), getSettings(), mochiStatus(member.id)]);
  return (
    <MochiTapper
      name={brand.characterName}
      word={brand.mochiWord}
      soundUrl={brand.soundUrl}
      voice={s.mochiVoice as MochiVoice}
      pointName={s.pointName}
      winPoints={s.mochiWinPoints}
      initial={status}
    />
  );
}
