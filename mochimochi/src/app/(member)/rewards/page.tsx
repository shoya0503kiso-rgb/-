import { redirect } from "next/navigation";

// ポイント交換は、いまは使わない（お店の方針でなし）。前のURLはホームへ
export default function RewardsPage() {
  redirect("/me");
}
