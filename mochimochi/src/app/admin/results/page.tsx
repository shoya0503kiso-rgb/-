import { RankingToggle } from "@/components/admin/RankingToggle";
import { RankingTable } from "@/components/RankingTable";
import { Card, Empty, PageHeader } from "@/components/ui";
import { formatDate, formatMonth, monthOf } from "@/lib/time";
import { prisma } from "@/server/db";
import { GAME_LABEL, GAME_RULE, gameRanking, isGameKind, type GameKind } from "@/server/rankings";
import { getSettings, today } from "@/server/settings";
import { DeleteMatchButton, GameTabs, ScoreForm } from "./ResultForm";

export default async function ResultsPage({ searchParams }: { searchParams: Promise<{ g?: string }> }) {
  const { g } = await searchParams;
  const game: GameKind = g && isGameKind(g) ? g : "darts";
  const [s, date] = await Promise.all([getSettings(), today()]);
  const month = monthOf(date);
  const [rows, recent] = await Promise.all([
    gameRanking(game, month),
    prisma.match.findMany({
      where: { game },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 30,
      include: { entries: { include: { member: true } } },
    }),
  ]);
  const visible = game === "darts" ? s.rankingDartsEnabled : s.rankingPokerEnabled;

  return (
    <div className="space-y-4">
      <PageHeader title="ダーツ・ポーカーの点数" description="会員を選んで、点数を入れるだけ。お客さんのランキングにすぐ出ます" />
      <GameTabs game={game} />
      <div className="grid gap-4 lg:grid-cols-2">
        <ScoreForm key={game} game={game} today={date} />
        <Card title={`今月（${formatMonth(month)}）の${GAME_LABEL[game]}ランキング`}>
          <p className="mb-2 text-xs text-slate-500">順位の決め方：{GAME_RULE[game].label}</p>
          <RankingTable rows={rows} unit={GAME_RULE[game].unit} limit={10} />
        </Card>
      </div>
      <Card title="最近入れた点数">
        {recent.length === 0 ? (
          <Empty>まだありません</Empty>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recent.map((m) =>
              m.entries.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span className="w-24 shrink-0 text-sm text-slate-500">{formatDate(m.date)}</span>
                  <span className="min-w-0 flex-1 truncate font-bold">{e.member.nickname}</span>
                  <span className="text-lg font-black tabular-nums">
                    {(e.score || 0).toLocaleString()}
                    <span className="ml-0.5 text-xs font-normal text-slate-500">点</span>
                  </span>
                  {e.points > 0 && <span className="text-xs text-rose-600">+{e.points.toLocaleString()}pt</span>}
                  {m.title && <span className="text-xs text-slate-400">{m.title}</span>}
                  <DeleteMatchButton id={m.id} />
                </li>
              )),
            )}
          </ul>
        )}
      </Card>
      <Card title="お客さんの画面に出す">
        <RankingToggle kind={game} visible={visible} />
      </Card>
    </div>
  );
}
