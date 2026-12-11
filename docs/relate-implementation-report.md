# Relate導入 初期実装レポート

C2の追補：継続同期を追加した現在の結果は、同じフォルダの[relate-c2-implementation-report.md](relate-c2-implementation-report.md)を参照。以下はC1初期実装時点の記録。

実施日：2026年12月10日（日本時間）。計画C1の初期実装とローカル検証を実施した。本番採用・デプロイ・ハッカソン提出は未実施。

## 実装場所とGit

- ブランチ：`feature/relate-integration`。
- 別worktree：`C:\Users\shoma\Documents\Codex\im-relate`。
- 基点：mainの`5549cd4`。コミット・push・mergeはしていない。新規ファイルを含む変更は作業ツリー上にある。
- 元の`C:\Users\shoma\Documents\IntellectualMap`はmainのまま。元の追跡済み変更5件と未追跡ファイルを保持したことをGit statusで確認した。
- 作業中のUI/Profileとガイドの計8ファイルを別worktreeへコピーし、その上で実装した。元ファイルは変更・削除していない。ルートnode_modulesや秘密の.env.localはコピーしていない。
- 新しい依存は別worktreeへインストールした。アプリの既存依存のversionはlockfile比較で変更なし。追加のテスト依存とその依存解決のみを追加した。
- 初回の長いworktreeパスでは追跡済みnpmキャッシュがWindowsの長さ制限に当たり失敗した。作成済みブランチを確認して短い上記パスでworktreeを作成した。旧パス下の一時ファイルはCodexのwork領域内に残る場合がある。

## 実装した機能

- Relate 1.5.0のNode native SDKを独立サービスへ版固定。
- スナップショットのowner・UUID・status・端点・重複・時刻・サイズ検証。既存ファイルの上書き拒否、単一transactionによるimport、全プロパティの読み戻しhashと件数検証。
- 元のUUIDと多重辺・方向・根拠を保持した永続store。
- 直接近傍、1～5ホップの到達集合、無重み最短経路。方向とrelation filterに対応。
- 200ノード/500辺の出力制限、各statement 1.5秒・全処理2秒、最大2子プロセス。打切り・到達不能・timeoutを分離。
- Next.jsの認証付き`POST /api/graph/explore`。ユーザーIDはsessionから取得。結果を現在のSupabaseのowner/approved条件で再認可し、現在の説明・根拠を再取得する。
- Atlasの2概念選択UI、中間概念・snapshot時刻・関係/根拠の表示、既存マップでの経路強調と概念詳細への接続。
- 既定OFFのfeature flag。既存の保存・抽出・Embedding・AI提案にRelate書込を追加していない。
- Supabase不要の合成ブラウザデモ。明示的な有効化と固定fixtureのowner/hash一致を要求し、実データの公開を防ぐ。
- 同時点snapshot取得用のSQL、Docker設定、実行/更新/停止/復旧のrunbook。

## 検証結果

|確認項目|結果|
|---|---|
|Windows x64 / Node 22.20.0 / native SDKロード|成功|
|グラフ・永続化・HTTP・分離テスト|10件合格|
|Next認証API・サービスclient・入力契約|10件合格|
|TypeScript|合格。production buildでも再確認|
|新規コードのlint:graph|合格|
|Next production build|合格。既存middleware非推奨警告あり|
|git diff --check|合格。Windowsの改行変換警告はあり|
|合成デモのheadless Edge操作|3ホップ・ホップ上限・逆方向・390px幅・JSエラーなしを確認|
|snapshotファイルを別プロセスで再読込|成功、同じ3ホップ経路|
|writer終了後のbackupコピーを別プロセスで検証|成功、件数/hash/経路一致|
|FULLモードの応答済みWAL書込を強制終了後に復元|成功|
|既存npm run lint|ESLint 9の既存設定欠落で失敗。全体の設定変更はせず、追加コード用lintを用意|
|Linux Docker / PostgreSQL実測|Docker daemonが停止しているため未実施。PG接続先も未設定|
|実ユーザーのログイン・資料登録等の操作回帰|実Supabaseセッション未接続のため未実施。既存機能維持の最終確認として残る|

ブラウザツールは起動に失敗したため、インストール済みEdgeをPlaywrightでheadless起動して代替検証した。個人のブラウザprofileは使用していない。

## 性能の予備測定

Windows x64、同一seedの1000ノード/5000辺、warmup30回、各測定100回×3run。
SQLiteはcovering索引・ANALYZE・WAL/FULL、RelateはUUID range索引・FULL。ID取得は両者で同じ出力項目を取得した。
各エンジンを独立プロセスで測定し、到達集合・距離・打切り状態を参照実装と照合した。

単位ms、各セルはp50 / p95。

|測定|SQLite|Relate 1.5.0|
|---|---:|---:|
|single_node|0.034 / 0.047|0.094 / 0.174|
|adjacency_ids|0.058 / 0.119|1.319 / 2.580|
|reachable_1_hops|0.100 / 0.151|1.344 / 2.532|
|reachable_2_hops|0.234 / 0.455|3.593 / 6.237|
|reachable_3_hops|0.867 / 1.699|11.883 / 17.261|
|reachable_4_hops|1.910 / 3.405|31.110 / 42.779|
|reachable_5_hops|1.801 / 3.431|31.366 / 47.638|
|create_update_delete_commit|1.889 / 2.460|4.056 / 7.895|

**この条件・候補実装ではRelateの高速化を確認できなかった。** グラフ探索を導入できることと、SQLite/PostgreSQLより速いことは別である。
本番採用の性能ゲートは未達/未判定であり、現行DBの置換・継続同期への拡張は進めていない。

これは最大200ノード/500辺に制限した幅優先探索の比較であり、全経路列挙・最大性能・全データ規模の評価ではない。
Relate側は各フロンティアの隣接をCypherで取得する候補実装で、単一の最適化されたCypher path queryとの比較は未実施。
アプリのHTTP処理には別途プロセス起動/storeロードが加わる。測定表の数値をAPI E2E応答時間とは呼ばない。
PostgreSQLは明示的にskip。RSSはランタイム・fixture込みで、冷たいOS cacheの起動・ベクトル検索・全削除/大量batch・多数ユーザー負荷は未測定。

## 主なファイル

リポジトリ内の相対パス。上記worktreeがルート。

|パス|役割|
|---|---|
|services/graph/src/contracts.mjs|入力/snapshot検証|
|services/graph/src/import.mjs|世代作成・検証|
|services/graph/src/store.mjs / explore.mjs|Cypher隣接取得・上限付きBFS|
|services/graph/src/runner.mjs / worker.mjs|別プロセスのtimeout・解放|
|services/graph/src/server.mjs / demo.html|認証サービス・合成デモ|
|app/src/lib/graph/|API契約・サーバー間client|
|app/src/app/api/graph/explore/route.ts|認証と正本での再認可|
|app/src/app/dashboard/graph-explorer.tsx / .module.css|探索UI|
|app/src/app/dashboard/dashboard.tsx / page.tsx / globals.css|既存画面への限定的な接続|
|app/tests/ / services/graph/test/|自動検証|
|bench/graph/|SQLite・Relate・任意PGの再現benchmark|
|ops/relate/export.sql / compose.yaml / runbook.md|エクスポート・実行・復旧|

## 実行方法

別worktreeのルートからPowerShellで実行する。既存data/demo.rlがある場合はimportを繰り返さず、別名の世代を作る。

```powershell
cd C:\Users\shoma\Documents\Codex\im-relate\services\graph
npm ci --ignore-scripts
# 初回のみ：
npm run import -- ../../examples/relate-demo/knowledge.json ../../data/demo.rl
$env:GRAPH_STORE='../../data/demo.rl'
$env:GRAPH_USER_ID='00000000-0000-4000-8000-000000000001'
$env:GRAPH_SERVICE_TOKEN=(node -p "require('node:crypto').randomBytes(32).toString('hex')")
$env:GRAPH_DEMO_ENABLED='true'
npm start
```

http://127.0.0.1:7475/demo をブラウザで開く。こちらが検証のために起動したサービスは終了した。
詳細はworktreeの`ops/relate/runbook.md`を参照。実アプリへの接続は対象ユーザーsnapshotとサーバー専用環境変数の設定が必要。

## 残る作業と扱い

- 実ユーザーのsnapshot・認証セッションでの接続確認と既存機能の回帰確認。
- Docker engineが使える環境でLinux imageと永続volumeを検証。開発用PostgreSQLを指定して比較する。
- 1万～10万ノード、hub/密グラフ、API E2E、メモリ/起動/検索品質の本検証。
- benchmark結果に基づく単一Cypher探索・常駐readerの検討。安全性を保って有用性が確認できた場合だけC2へ進む。
- 必要ならホスティング先・予算・実ユーザー分離を確定する。契約・本番デプロイは行っていない。
- READMEと合成永続storeは用意したが、デモ動画の制作・公開GitHubへのpush・topic付与・Devpost提出は未実施。
- C2 outbox、GraphRAG、ベクトル検索のRelate移行、自動PostgreSQL fallbackは未実装。

## ロールバック

アプリの`GRAPH_EXPLORER_ENABLED=false`で新機能を止め、探索サービスを終了する。Supabaseのデータを戻す処理は不要。
既存mainへのmergeやDB migrationを行っていないため、元のアプリはそのまま利用できる。
