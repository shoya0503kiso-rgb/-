import { BottomNav } from "@/components/member/BottomNav";
import { BrandHeader } from "@/components/member/BrandHeader";
import { LineFriendNudge } from "@/components/member/LineFriendNudge";
import { LineLinker } from "@/components/member/LineLinker";
import { lineLoginEnabled } from "@/server/line";
import { getMember } from "@/server/member-auth";
import { getBrand, getSettings, visibleRankings } from "@/server/settings";

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const [brand, member, s] = await Promise.all([getBrand(), getMember(), getSettings()]);
  const v = visibleRankings(s);
  // 公式LINE を始めた後、仮登録の会員が開いたら LINE を紐付ける
  const needsLink = lineLoginEnabled() && member && !member.lineUserId;
  // LINE で連携済みで、まだ公式LINE の友だちでない人に、友だち追加をすすめる（友だち追加のURLを設定したときだけ）
  const addFriendUrl = process.env.LINE_ADD_FRIEND_URL ?? "";
  const nudgeFriend = lineLoginEnabled() && member?.lineUserId && /^https:\/\//.test(addFriendUrl);
  return (
    <div className="min-h-dvh bg-mochi-50">
      <header className="sticky top-0 z-10 border-b border-rose-100 bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-md px-4 py-2">
          <BrandHeader brand={brand} />
        </div>
      </header>
      <main className="mx-auto max-w-md px-4 pt-4 pb-28">
        {needsLink && <LineLinker liffId={process.env.NEXT_PUBLIC_LIFF_ID ?? ""} />}
        {nudgeFriend && <LineFriendNudge liffId={process.env.NEXT_PUBLIC_LIFF_ID ?? ""} addFriendUrl={addFriendUrl} />}
        {children}
      </main>
      <BottomNav showRanking={v.darts || v.poker || v.submarine} />
    </div>
  );
}
