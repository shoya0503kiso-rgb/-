import Link from "next/link";
import { Panel } from "@/components/member/Panel";
import { RankingTable } from "@/components/RankingTable";
import { cx } from "@/components/ui";
import { IMG } from "@/lib/brand-images";
import { addMonths, formatMonth, isValidMonth, monthOf } from "@/lib/time";
import { requireMember } from "@/server/member-auth";
import { GAME_RULE, gameRanking, submarineRanking } from "@/server/rankings";
import { getSettings, today, visibleRankings } from "@/server/settings";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "darts", label: "🎯 ダーツ", img: IMG.rankDarts },
  { key: "poker", label: "🃏 ポーカー", img: IMG.rankPoker },
  { key: "submarine", label: "🍺 サブマリン", img: IMG.rankSubmarine },
] as const;

export default async function RankingPage({ searchParams }: { searchParams: Promise<{ t?: string; m?: string }> }) {
  const sp = await searchParams;
  const member = await requireMember("/ranking");
  // 管理画面でオフにしたランキングは出さない
  const visible = visibleRankings(await getSettings());
  const tabs = TABS.filter((t) => visible[t.key]);
  if (tabs.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold">ランキング</h1>
        <Panel>
          <p className="py-6 text-center text-sm text-slate-500">ランキングはただいま準備中です</p>
        </Panel>
      </div>
    );
  }
  const tabInfo = tabs.find((t) => t.key === sp.t) ?? tabs[0];
  const tab = tabInfo.key;
  const current = monthOf(await today());
  const month = sp.m === "all" && tab !== "submarine" ? "all" : sp.m && isValidMonth(sp.m) ? sp.m : current;
  const rows = tab === "submarine" ? await submarineRanking(month) : await gameRanking(tab, month);
  const href = (t: string, m: string) => `/ranking?t=${t}&m=${m}`;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">ランキング</h1>
      <div className={cx("grid gap-1 rounded-2xl bg-white p-1 ring-1 ring-rose-100", ["", "grid-cols-1", "grid-cols-2", "grid-cols-3"][tabs.length])}>
        {tabs.map((t) => (
          <Link key={t.key} href={href(t.key, month === "all" && t.key === "submarine" ? current : month)} className={cx("rounded-xl py-2 text-center text-sm font-bold", tab === t.key ? "bg-rose-500 text-white" : "text-slate-600")}>
            {t.label}
          </Link>
        ))}
      </div>
      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-rose-100">
        {/* 絵は白い背景なので、切らずに全部見せる */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={tabInfo.img} alt="" className="mx-auto max-h-52 w-full object-contain" />
        <p className="border-t border-rose-50 px-3 py-2 text-center text-sm font-bold text-rose-700">
          {tab === "submarine" ? "🍺 その月に飲んだサブマリンの杯数で競います" : tab === "darts" ? "🎯 その月にいちばん良かった1回の点数で競います" : "🃏 その月の点数の合計で競います"}
        </p>
      </div>

      <div className="flex items-center justify-between text-sm">
        {month === "all" ? (
          <span />
        ) : (
          <Link href={href(tab, addMonths(month, -1))} className="rounded-full bg-white px-3 py-1 ring-1 ring-slate-200">
            ‹ 前月
          </Link>
        )}
        <span className="font-bold">{month === "all" ? "通算" : formatMonth(month)}</span>
        {month === "all" || month >= current ? (
          <span className="w-16" />
        ) : (
          <Link href={href(tab, addMonths(month, 1))} className="rounded-full bg-white px-3 py-1 ring-1 ring-slate-200">
            次月 ›
          </Link>
        )}
      </div>
      {tab !== "submarine" && (
        <div className="text-center text-xs">
          {month === "all" ? (
            <Link href={href(tab, current)} className="text-rose-600 underline">
              月間に戻す
            </Link>
          ) : (
            <Link href={href(tab, "all")} className="text-rose-600 underline">
              通算ランキングを見る
            </Link>
          )}
        </div>
      )}

      <Panel>
        <RankingTable rows={rows} unit={tab === "submarine" ? "杯" : GAME_RULE[tab].unit} highlightId={member.id} podium />
      </Panel>
      <p className="text-center text-xs text-slate-500">
        {tab === "submarine" ? "サブマリンは毎月1日にリセットされます" : "点数はお店のスタッフが入れます。毎月1日から新しい月のランキングになります"}
      </p>
    </div>
  );
}
