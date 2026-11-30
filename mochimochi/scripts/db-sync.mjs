// ビルド時に本番DB（PostgreSQL）のテーブルをスキーマに合わせる。
// SQLite（ローカル・CI）では何もしない。データが消える変更は prisma が拒否するので、その場合はビルドが止まる。
import { execSync } from "node:child_process";
import { isPostgres, normalizeDbUrls } from "./db-url.mjs";

const { databaseUrl, directUrl } = normalizeDbUrls(process.env);
const vercelEnv = process.env.VERCEL_ENV;
if (!isPostgres(databaseUrl)) {
  // Vercel の本番なのにデータベースがつながっていない（変数名の付け間違いなど）。黙って通すと公開後に全画面がエラーになるので止める
  if (vercelEnv === "production") {
    console.error("db-sync: 本番なのに DATABASE_URL が PostgreSQL の接続先になっていません。Vercel の Environment Variables に DATABASE_URL があるか確認してください（Neon をつなぐときの Custom Prefix は空のまま）");
    process.exit(1);
  }
  console.log("db-sync: PostgreSQL ではないためスキップ");
  process.exit(0);
}
// プレビュー公開では本番データベースの形を変えない（マージ前の変更が本番に入らないように）
if (vercelEnv && vercelEnv !== "production") {
  console.log(`db-sync: ${vercelEnv} の公開なのでスキップ（データベースの形を変えるのは本番の公開だけ）`);
  process.exit(0);
}
execSync("npx prisma db push --skip-generate", {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: databaseUrl, DIRECT_URL: directUrl },
});
console.log("db-sync: テーブルをスキーマに合わせました");
