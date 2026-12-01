import { RankingToggle } from "@/components/admin/RankingToggle";
import { Card, PageHeader } from "@/components/ui";
import { lineLoginEnabled } from "@/server/line";
import { prisma } from "@/server/db";
import { getBrand, getRankTiers, getSettings } from "@/server/settings";
import { SettingsForms } from "./SettingsForms";

export default async function SettingsPage() {
  const [s, brand, ranks, rules] = await Promise.all([getSettings(), getBrand(), getRankTiers(), prisma.placePointRule.findMany({ orderBy: { place: "asc" } })]);
  return (
    <div className="space-y-4">
      <PageHeader title="設定" description="ロゴ・店名・ポイント量・ゲームの確率・ランクなど。数字はすべて仮の値なので、運用しながら調整してください" />
      <Card title="ランキングの公開">
        <p className="mb-1 text-xs text-slate-500">オフにすると、お客さんの画面（ランキング・マイページの順位）に出なくなります。結果やサブマリンの入力・ポイント付与はそのまま続きます</p>
        <div className="divide-y divide-slate-100">
          <RankingToggle kind="darts" visible={s.rankingDartsEnabled} />
          <RankingToggle kind="poker" visible={s.rankingPokerEnabled} />
          <RankingToggle kind="submarine" visible={s.rankingSubmarineEnabled} />
        </div>
      </Card>
      <SettingsForms
        brand={{
          storeName: s.storeName,
          storeSubName: s.storeSubName,
          pointName: s.pointName,
          characterName: s.characterName,
          mochiWord: s.mochiWord,
          logoUrl: brand.logoUrl,
          hasLogo: brand.hasLogo,
          soundUrl: brand.soundUrl,
        }}
        numbers={{
          dayChangeHour: s.dayChangeHour,
          checkinPoints: s.checkinPoints,
          stampsPerCard: s.stampsPerCard,
          stampCardBonus: s.stampCardBonus,
          mochiWinOdds: s.mochiWinOdds,
          mochiWinPoints: s.mochiWinPoints,
          mochiDailyWinLimit: s.mochiDailyWinLimit,
          mochiVoice: s.mochiVoice,
          slotEnabled: s.slotEnabled,
          slotCost: s.slotCost,
          slotDailyLimit: s.slotDailyLimit,
          slotPayBar: s.slotPayBar,
          slotPayBell: s.slotPayBell,
          slotPayGrape: s.slotPayGrape,
          slotPayCherry: s.slotPayCherry,
          slotChanceBonus: s.slotChanceBonus,
          slotSkillBonus: s.slotSkillBonus,
          lotteryEnabled: s.lotteryEnabled,
          lotteryPrice: s.lotteryPrice,
          lotteryMaxTickets: s.lotteryMaxTickets,
          lotteryDrawHour: s.lotteryDrawHour,
          guestSignupEnabled: s.guestSignupEnabled,
          geoEnabled: s.geoEnabled,
          geoLat: s.geoLat,
          geoLng: s.geoLng,
          geoRadiusM: s.geoRadiusM,
        }}
        ranks={ranks.map((r) => ({ name: r.name, minVisits: r.minVisits, color: r.color }))}
        placePoints={{
          darts: rules.filter((r) => r.game === "darts").map((r) => r.points),
          poker: rules.filter((r) => r.game === "poker").map((r) => r.points),
        }}
        lineEnabled={lineLoginEnabled()}
      />
    </div>
  );
}
