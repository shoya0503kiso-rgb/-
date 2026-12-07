import Link from "next/link";
import { Panel } from "@/components/member/Panel";
import { RankingTable } from "@/components/RankingTable";
import { cx } from "@/components/ui";
import type { MochiVoice } from "@/lib/mochi-voice";
import { formatMonth, monthOf } from "@/lib/time";
import { requireMember } from "@/server/member-auth";
import { mochiStatus } from "@/server/mochi";
import { mochiRanking } from "@/server/rankings";
import { getBrand, getSettings, today } from "@/server/settings";
import { MochiTapper } from "./MochiTapper";

export const dynamic = "force-dynamic";

export default async function MochiPage({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const sp = await searchParams;
  const member = await requireMember("/mochi");
  const month = monthOf(await today());
  const all = sp.r === "all";
  const [brand, s, status, rows] = await Promise.all([getBrand(), getSettings(), mochiStatus(member.id), mochiRanking(all ? "all" : month)]);
  return (
    <div className="space-y-6">
      <MochiTapper
        name={brand.characterName}
        word={brand.mochiWord}
        soundUrl={brand.soundUrl}
        voice={s.mochiVoice as MochiVoice}
        pointName={s.pointName}
        winPoints={s.mochiWinPoints}
        initial={status}
      />

      {/* なでた回数のランキング */}
      <section id="ranking" className="space-y-3">
        <h2 className="text-center text-lg font-black text-rose-600">👑 なでなでランキング</h2>
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-white p-1 ring-1 ring-rose-100">
          {[
            { key: "month", label: `${formatMonth(month)}`, href: "/mochi#ranking", on: !all },
            { key: "all", label: "通算", href: "/mochi?r=all#ranking", on: all },
          ].map((t) => (
            <Link key={t.key} href={t.href} scroll={false} className={cx("rounded-xl py-2 text-center text-sm font-bold", t.on ? "bg-rose-500 text-white" : "text-slate-600")}>
              {t.label}
            </Link>
          ))}
        </div>
        <Panel>
          <RankingTable rows={rows} unit="回" highlightId={member.id} limit={20} podium />
        </Panel>
        <p className="text-center text-xs text-slate-500">
          {all ? `これまでに${brand.characterName}をなでた回数の合計です` : "今月なでた回数で競います（毎月1日のお昼12時にリセット）"}
          <br />
          ランキングはページを開き直すと新しくなります
        </p>
      </section>
    </div>
  );
}
