# Relate探索サービスの実行・検証・復旧

## 今回の実装範囲

Supabaseを正本に維持するC1と、outboxで変更を追従するC2を実装した。既定はC1のsnapshotモード。
近傍・1～5ホップ到達集合・無重み最短経路を取得できる。経路探索はRelateへ方向別の隣接クエリを発行する、訪問済み管理付きの幅優先探索である。
クライアントから任意Cypher、ユーザーID、ファイルパスを受け付けない。

対象ユーザー1人につきサービス1個がMVPの単位である。複数ユーザーの自動ストア振分け、GraphRAGは含まない。
複数ユーザーへ公開する前に、ユーザーごとのサービス/プロセス割当・容量・認証の運用設計が必要。

C1ではNode SDKにcloseがないため、探索は最大2つの短命子プロセスで実行する。各プロセスがread-onlyでstoreを開き、終了で解放する。
全処理に2秒、各statementに1.5秒、出力に200ノード・500辺・5ホップの上限を設定する。
これは安全性と再現性を優先した構成で、リクエストごとの起動・ロードコストがある。C2は単一の常駐書込所有者と1本のSDK connectionを再利用し、そのプロセス内で探索も実行する。C2の起動・同期・運用は第7節を参照。

## 1. 合成データだけで動かす

Node.js 22以上が必要。以下はリポジトリルートを開いたPowerShellで実行する。

```powershell
cd services/graph
npm ci --ignore-scripts
npm run import -- ../../examples/relate-demo/knowledge.json ../../data/demo.rl
$env:GRAPH_STORE='../../data/demo.rl'
$env:GRAPH_USER_ID='00000000-0000-4000-8000-000000000001'
$env:GRAPH_SERVICE_TOKEN=(node -p "require('node:crypto').randomBytes(32).toString('hex')")
$env:GRAPH_DEMO_ENABLED='true'
npm start
```

ブラウザで [合成データのデモ](http://127.0.0.1:7475/demo) を開く。
画面上部のLanguage / 言語から日本語・Englishを切り替えられる。選択と検索結果を保持し、次回アクセス時も言語設定を復元する（ブラウザ保存が可能な場合）。翻訳はデモ画面の表示のみで、合成データやstoreのhashは変更しない。
ウェーバー→AI自動化は3ホップ、最大2ホップでは経路なし、逆方向は「両方向」または「入る関係」で取得できる。
合成データの関係は動作説明用で、学術的な主張ではない。

既存の出力ファイルがある場合、importは上書きを拒否する。再生成は`demo-v2.rl`など新しい名前にし、GRAPH_STOREを変更してサービスを再起動する。
import失敗で予約済み空ファイルが残る場合も、別名で再実行する。既存の成功世代を削除してやり直さない。

公開デモは既定で無効。GRAPH_DEMO_ENABLED=trueでもownerとsnapshot hashが配布した合成データに一致しなければ起動を拒否する。
通常の`/explore`には32文字以上のBearer tokenとX-Graph-User-Idが必要。デモページへtokenを送らない。

## 2. 実アプリとの接続

1. Supabase Auth/DB/StorageとGeminiの既存設定を用意する。[アプリ手順](../../app/README.md)を参照。
2. [export.sql](export.sql)を認証済みの対象ユーザーとして、1つのSQL文として実行し、結果JSONだけを`data/snapshot.json`へ保存する。管理SQL画面のauth.uid()はNULLになるため、管理者が対象UUIDを明示的に選ぶ必要がある。
3. 出力を確認する。このSQLは同ownerのapprovedノードと、両端がその集合内のapprovedエッジだけを対象とする。元ファイル本文、署名URL、Embedding、Auth情報はexportしない。
4. `npm run import -- ../../data/snapshot.json ../../data/user-v1.rl`で新しいstoreを生成する。importはUUID、重複、owner、端点、status、時刻を検証し、全プロパティを読み戻したhashと件数を照合する。
5. サービスを`GRAPH_STORE=../../data/user-v1.rl`、`GRAPH_USER_ID=<対象UUID>`、十分長いtokenで起動する。**GRAPH_DEMO_ENABLEDはfalseに戻す。**
6. アプリの`app/.env.local`へ下記のサーバー専用変数を追加し、アプリを再起動する。

```dotenv
GRAPH_EXPLORER_ENABLED=true
GRAPH_SERVICE_URL=http://127.0.0.1:7475
GRAPH_SERVICE_TOKEN=<サービスと同じtoken>
```

`NEXT_PUBLIC_`をtokenの変数名に付けない。外部サーバーへ接続する場合はHTTPSを必須にしている。TLS終端はホスティング側/proxyで構成する。
Vercelの通常Functionsへstoreを保存しない。GRAPH_SERVICE_URLは到達可能な外部サービスを指す必要がある。

Atlasに「概念をつなぐ経路」が表示される。2概念・方向・ホップ数を指定し、結果の中間概念や現在の根拠を確認する。
「マップで経路を強調」で概念表示へ切り替え、該当ノードとエッジを強調する。概念ボタンから既存の定義・出典表示を開ける。

snapshot取得後の追加・変更は探索へ即時反映されない。結果にはasOfを表示する。
Next APIは返却された全ノード/辺をSupabaseの現在の認証・owner・approved条件で再確認し、現在の説明/根拠を読み直す。
削除・非承認・端点/関係変更があれば409を返す。古いsnapshotから情報を復活させない。
新しい関係が加わった場合の「最短」はsnapshot時点の最短であり、現在のDB全体の最短保証ではない。

## 3. 検証コマンド

```powershell
# services/graph で
npm test
npm run smoke   # data/demo.rl作成後
node test/browser.mjs  # インストール済みEdgeでheadlessテスト

# app で
npm ci --ignore-scripts
npm test
npm run lint:graph
npx tsc --noEmit --incremental false
npm run build
```

ネイティブSDKのテストはWindows x64で確認した。Linux Dockerビルド・実Supabaseセッションでの回帰操作は別途必要。
既存の`npm run lint`はESLint 9の設定ファイルが存在せず失敗する。今回の追加コード用に`npm run lint:graph`を用意し、既存の画面全体の無関係な修正は避けた。
ブラウザテストは合成デモの3ホップ、上限2、逆方向、390px幅での折返し、JSエラーなしを確認する。実ユーザーの認証を代替するテストではない。

## 4. ベンチマーク

```powershell
# services/graph で。出力はbench/graph/results/。
$env:BENCH_NODES='1000'
$env:BENCH_REPEATS='300'
$env:BENCH_RUNS='3'
npm run bench
```

各エンジンは独立プロセスで実行し、seed固定・1ノードあたり5辺を使う。
単一検索、接続ID、1～5ホップ到達集合、create/update/delete（各commit）、RSS/peak、disk本体＋WAL、warm process起動を測る。
SQLiteはWAL/FULL、foreign_keys=ON、coveringの出入索引とANALYZE、RelateはUUID索引・FULLで比較する。
Relateベンチマークにはdirectory storeを使い、writer稼働中の.rlをコピーしない。

両者の探索結果と距離・打切り状態を同じ参照実装に照合する。到達集合は200ノード/500辺までであり、全経路列挙や巨大グラフの容量試験ではない。
候補のSQL/Cypher実装の比較であって、各製品の最適性能の証明ではない。
RSSにはfixtureやランタイムも含む。起動測定はOS cacheを消しておらずcold startupと呼ばない。
ロード時間はimport hash検証も含み、索引作成だけの時間ではない。

PostgreSQL比較は開発専用DBの`PG_BENCH_URL`がある場合のみ実施する。セッション限定TEMP tablesを作るため、本番テーブルへの書込はしない。
URL未設定なら明示的にskipする。PostgreSQLサーバーのRSSはクライアントから測れないため未測定と記録する。
今回の実行結果・未検証事項は[実装レポート](../../docs/relate-implementation-report.md)を参照。

## 5. Docker（設定のみ、Linux実行は未検証）

`data/graph.rl`に対象の成功世代を、**writerを終了してから**コピーする。
`ops/relate`でGRAPH_USER_IDとGRAPH_SERVICE_TOKENを設定して`docker compose up --build`を実行する。
volumeはread-only、公開portは127.0.0.1:7475のみ。外部公開時はTLS・通信認証と容量を別途構成する。
この手順はDockerエンジンが起動している環境が必要。今回はDocker daemon停止のため実行していない。

## 6. 更新・backup・ロールバック

- 実データの再export→新しいstore名へimport→別portのサービスで確認→GRAPH_SERVICE_URLの切替、の順序で更新する。進行中requestを完了させてから旧サービスを終了する。
- snapshot asOfだけを変更して同じ世代と扱わない。各世代は内容hashを持つ。更新中のsnapshotをHTTPから上書きするAPIはない。
- .rlのコピーは、すべてのwriter/readerプロセス終了後に行う。directory storeは公式のrelate cloneを利用する。今回、backup自動化や稼働中のbackup検証は未実装。
- コピー先を新しいread-only workerで開き、件数と既知経路を確認する。元の世代を上書きしない。
- アプリのGRAPH_EXPLORER_ENABLED=falseで新機能を停止できる。既存の資料登録・保存・AI処理はRelateへ依存しない。
- PostgreSQLへの逆移行は不要。探索用投影を停止するだけで元のDBを使い続けられる。
- SQLでの自動探索fallbackは今回未実装。サービス障害時は新規探索だけを利用不可とし、到達不能とは表示しない。

公開GitHubへのpush、topic追加、動画公開、ホスティング契約・デプロイは今回行っていない。

## 7. C2継続同期の実行（隔離環境で確認してから）

この手順のコードは用意済みだが、**実Supabaseにはmigrationを適用していない**。
最初は既存プロジェクトとは別の開発・検証DBで、既存9migrationを適用したスキーマに対して確認する。
PGliteの統合テストは簡略化した基礎スキーマに実際のC2 migrationを適用する。複数接続のlock競合・実Supabaseの権限・TCP/TLS接続を検証するものではない。

### DB側の準備

`app/supabase/migrations/0010_graph_projection_outbox.sql`をレビューし、検証DBへ通常のmigration手順で適用する。
SQLはstate/outbox、trigger、worker用のclaim/capture/ack/fail/resume関数を追加する。既存アプリのAPIからRelateへ直接二重書込しない。

通常ユーザーのanon/authenticatedロールにはoutbox表と同期関数へのアクセスを許可しない。
workerにはservice_role向けの同期関数を実行できる専用のDBログインを使う。実アプリのブラウザ用キー、SupabaseのJWTキーをDB接続パスワードの代わりにしない。
実運用では専用ロールへの必要な関数権限のみの付与を確認し、遠隔DB接続はTLSを構成する。

### サービスの起動

既存のC1 `.rl`ファイルを変更しない。C2は別の**directory store**を指定する。
以下は`services/graph`で実行するPowerShellの例。実際の接続文字列やtokenはGitへ保存しない。

```powershell
npm ci --ignore-scripts
$env:GRAPH_MODE='sync'
$env:GRAPH_STORE='../../data/c2/graph'
$env:GRAPH_USER_ID='<対象ユーザーUUID>'
$env:GRAPH_SERVICE_TOKEN='<十分長いサービス用token>'
$env:GRAPH_DATABASE_URL='<検証DBの接続文字列>'
$env:GRAPH_DEMO_ENABLED='false'
npm start
```

アプリ側のGRAPH_SERVICE_URL/TOKEN、GRAPH_EXPLORER_ENABLEDの設定はC1と共通。
最初は現在の承認済みグラフをDBから取得してbootstrapし、以後は通常1秒間隔で確認する。初期snapshotとイベント境界の手動調整は不要。
`.env.example`は変数名の見本で、Nodeが自動読込するファイルではない。

### 同期の仕組み

1. データ変更のtriggerがownerのstate行をロックし、revisionを増やしてoutboxに通知を記録する。元データ変更と同じtransactionなので、rollbackされた変更の通知も残らない。
2. workerが60秒のleaseを取得し、Relate内の永続checkpointからepoch/revisionを読む。
3. capture関数がstate行を保護したまま、ローカルrevisionから現在のrevisionまでの変更対象と現在の承認済みデータをまとめて取得する。
4. 書込所有プロセスが変更とepoch/revisionを1つのRelate transactionでcommitする。対象ノードの隣接辺も更新し、承認取消・再承認・削除を扱う。
5. commitの応答後にoutboxを処理済みにする。ackが失われた場合も、Relate内のcheckpointで二重反映を防ぐ。

captureは1000イベントを超えるバックログ、通知の欠落、初回、source epoch変更、owner削除では完全再構築を選ぶ。通常時は差分だけを反映する。
上限は10万ノード・50万辺、capture JSONのノード/辺部分は64MiB。大きすぎる場合はackせず同期を止め、容量を再設計する。
出典リンクとsourcesの変更も通知を記録するが、Relateに元資料本文や出典リンク自体を複製していないため、これらの通知は鮮度の更新に使う。根拠と表示権限は探索APIが現在のSupabaseで再確認する。

sourceの更新番号はowner内で直列化する。異なるownerには独立したrevisionがある。
**既存の承認API全体を原子的にしたわけではない。** 複数のAPI書込の途中状態がcommit済みであれば、それも同期対象となる。
複数ownerや同じ行を異なる順で更新する長いtransactionではPostgreSQLのdeadlock/retry設計が必要。これは実DBの並行試験で別途確認する。

### 同期状態と障害時

- `/health`は公開可能な最小の成否だけを返す。初期化前・同期障害・pausedでは503となる。
- 同じBearer tokenとX-Graph-User-Idを付けた`GET /sync-status`で、current/waiting/lagging/unavailable/paused、反映済みrevision、最後に確認したrevision・日時を確認できる。
- 探索結果にも同期状態を付ける。currentは**最後のDB確認時点まで**の意味で、保存直後の即時一致を保証しない。
- Relate停止中も、正本とoutboxの保存は継続する。DB自体の障害やoutboxの容量不足まで無影響という意味ではない。
- 一時的失敗は指数的に待ち時間を増やして再試行する。最大待ち時間は60秒。同じownerで8回続けて失敗するとpausedにして通知を保持する。
- 探索と反映は同じ書込所有者で直列化する。所有者が処理中ならbusyを返し、busyは失敗回数に数えない。
- writerが終了した場合は次の要求で再起動し、WALから回復する。親サービスが終了したら子writerも終了し、lockを残さない。

pausedの原因を修正してから、管理者または権限のあるworker接続で次を実行する。

```sql
select public.graph_projection_resume('<対象ユーザーUUID>'::uuid);
```

既存のleaseは奪わない。失効待ち・処理中の場合はその終了を待つ。
DBを過去のbackupへ戻した結果、同じepochのsource revisionがローカルより小さくなった場合は同期を拒否する。C2サービスを止め、**新しいdirectory store**でbootstrapし直してから切り替える。

処理済みoutboxは自動削除しない。監査・復旧用の保持期間を決めてから、管理者が古いprocessed_atの行だけを削除する。
未処理行やstate行を削除しない。古い投影で必要な履歴がなくなっても、次のcaptureは欠落を検出して全再構築する。

### Dockerとロールバック

Linuxでの実行確認後、`docker compose -f compose.sync.yaml up --build`でC2用構成を使える。
`data/c2`は書込可能な別volume、サービスは単一プロセス/単一ownerとし、同じstoreへ複数サービスを接続しない。Linuxではvolumeをコンテナ内のnodeユーザーが書ける権限にする。
Dockerのhealthcheckは障害を表示するが、unhealthyだけで自動再起動する保証はない。監視基盤の扱いを別途決める。

停止時はアプリのGRAPH_EXPLORER_ENABLED=false、サービス停止の順。元DBへの逆移行は不要。
triggerを残せばoutboxが蓄積するので、長期停止時は容量を監視する。恒久撤退時は管理者が対象triggerを無効化する手順を別途レビューする。
triggerを無効化した期間の変更は通知されない。再有効化する場合は、新しいstoreへのbootstrapまたは管理者によるresetイベントで完全再構築する。

## 8. C2の検証範囲

`npm test`でC1とC2をまとめて実行する。C2は実際のmigration SQLを隔離PGliteへ適用し、native Relateと接続して検証する。
bootstrap、差分、rollback、権限拒否、lease期限切れ、ack喪失、再送、停止復旧、承認取消/再承認、カテゴリ、出典削除、他人の端点除外、owner削除、通知欠落、source epoch変更、TRUNCATE、HTTP経由の自動追従を含む。
実SupabaseのRLS/権限構成、PostgreSQLの複数接続間のlock競合、Linux/Docker、大規模負荷と同期遅延SLOは未検証。C2実装だけを根拠に本番採用や性能優位を宣言しない。
