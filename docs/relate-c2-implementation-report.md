# C2継続同期：実装・検証レポート

実施日：2026年12月10日。ユーザーの「実装を続けてください」の指示に基づき、C1の専用worktreeへC2を追加した。
**変更通知と継続同期のコードを実装し、隔離PGlite＋native Relateで検証した。実Supabaseへのmigration適用、本番接続・公開は行っていない。**

## 実装場所

- ブランチ：`feature/relate-integration`。
- worktree：`C:\Users\shoma\Documents\Codex\im-relate`。
- 元の`C:\Users\shoma\Documents\IntellectualMap`はmainのまま。作業前と同じ追跡済み変更5件・未追跡ファイルが残っていることをGit statusで確認した。
- コミット・push・mergeは行っていない。C1とユーザーの既存作業を保持したまま、作業ツリーに追加している。

## 追加した処理

|対象|実装内容|
|---|---|
|DB通知|`0010_graph_projection_outbox.sql`でstate/outbox、変更trigger、worker用関数を追加|
|通知の対象|nodes、edges、node_categories、source_nodes、source_edges、sources、auth.users削除。管理TRUNCATEもreset通知|
|原子性|各正本変更と通知を同じPostgreSQL transactionに記録。既存承認API全体の原子化は含まない|
|変更番号|ownerごとのstate行をロックしてrevisionを採番。単純な全体連番の最大IDをcursorにしない|
|権限|通常のanon/authenticatedにoutbox表と同期関数を公開しない。worker関数はservice_role向け|
|初回同期|現在の承認済みグラフを整合captureしてbootstrap。手動exportはC2では不要|
|差分同期|影響ノード・辺と、変更ノードに接続する現在の辺を再取得して反映|
|配送|lease、期限切れ拒否、commit後のack、再送、指数バックオフ、連続8回失敗時のpaused|
|冪等性|Relate内のepoch/revision checkpointとグラフ変更を同時commit。ack喪失でも二重反映しない|
|再構築|初回・1000件超バックログ・通知欠落・source epoch変更・resetでは全再構築|
|削除|承認取消、削除、再承認、owner削除を反映。owner削除後もstate/checkpointを残し、古い通知で復活させない|
|writer|C2は単一の常駐所有プロセスと1本のSDK connectionを再利用。読み取りもこのプロセスを経由|
|プロセス復旧|writer停止後は次の要求で再起動しWALから回復。親の切断時は子writerも終了|
|監視|公開healthは成否のみ。認証付きsync-status、探索結果への同期状態追加、画面の待機・停止表示|
|運用|C1は既定のまま。C2専用の環境変数見本、書込可能volumeのCompose構成、起動・再開・復旧手順|

C2のサービスもユーザー1人につき1つのstoreが対象。複数ユーザーの自動振分け・複数writer・クラスタ構成は追加していない。
元資料本文やStorageのファイル、出典リンクそのものはRelateへ複製しない。出典変更は通知・鮮度へ反映し、現在の表示権限と根拠はNext APIがSupabaseで確認する。

## 順序と整合性について決めたこと

owner内のrevisionはstate行のtransaction lockにより直列化する。異なるownerは独立する。
workerはローカルcheckpointからcapture時点のrevisionまでの通知をまとめて確認し、その時点のデータを取得する。
途中のrevisionまでしか処理していないのに、それ以後に変更された最新の値だけを取り込んで「同期済み」と扱う設計を避けた。

通常は差分、通知が多すぎる場合や不足する場合は全再構築する。全再構築時も既存のSupabaseデータは変更しない。
sourceの同一epochのrevisionが後退した場合は自動上書きせず停止する。DB復元後は新しい投影directoryでbootstrapして切り替える。

epoch/revisionは文字列で受け渡し、JavaScriptのNumberへ変換してbigintを丸めない。
探索応答のcurrentは、その応答のcheckpointと最後に観測したepoch/revisionが一致するときだけ返す。保存直後の即時一致の保証ではない。

## 検証結果

|確認|結果|
|---|---|
|サービス側の全自動テスト|28件合格（C1 10件＋C2 18件。Node test runner集計には親テストを含む）|
|アプリ側自動テスト|12件合格|
|TypeScript・Next production build|合格。既存middlewareの非推奨警告は残る|
|新規コードのlint:graph|合格|
|SQLの適用|隔離PGliteに実際のC2 migration SQLを適用して検証|
|Relate|実際の1.5.0 native SDK・永続directory storeを使用|
|HTTP自動追従|元SQLへのエッジ追加後、サービスを再起動せず3ホップ→1ホップへの変化を確認|
|Linux Docker・実Supabase|未実施。Docker daemon停止、実DB接続は未設定・未適用|

C2統合テストの具体的な確認項目：

- 元transactionのrollbackで通知もrollbackされる。
- 通常ユーザーからの表参照・同期関数実行を拒否する。
- 二重claimを防ぎ、古いleaseのack/failで新しいleaseを解除しない。
- bootstrap、ノード説明、カテゴリ、新規ショートカット、辺削除、承認取消・再承認を反映する。
- 出典削除が承認済みノードを削除しない。
- DBへのackが失われても、commit済みグラフと通知を安全に再照合する。
- 異なるownerや古い基点を持つbatchを拒否し、同じbatchは重複適用しない。
- sourceが一時停止しても以前の投影を保持し、未処理通知を消さない。
- 不正データで8回失敗するとpausedにし、修正・resume後に復旧する。
- 通知履歴の欠落、新しいsource epoch、管理TRUNCATEで全再構築する。
- writerの強制終了と親IPC切断から復旧し、checkpointを保つ。
- owner削除で投影を空にし、別ownerの元データを残す。
- 他ownerのノードへ向いた不正エッジをSQL capture段階で除外する。
- HTTPで同期状態の認証と自動追従を確認する。

PGliteはPostgreSQLのWASM実装だが、テストの基礎スキーマはC2が参照する表・FKに絞っている。
実Supabaseの全migration・RLS・拡張を再現したものではない。特に複数の接続・transaction間のlock競合やdeadlockは、本番型PostgreSQLで別途確認が必要。
通常のpgドライバーを使う接続実装は用意したが、実DBへのTCP/TLS接続は試していない。

## 主な追加・変更ファイル

|パス（worktree内）|役割|
|---|---|
|app/supabase/migrations/0010_graph_projection_outbox.sql|state/outbox、trigger、claim/capture/ack/fail/resume|
|services/graph/src/sync-source.mjs|PostgreSQLとのパラメータ化通信|
|services/graph/src/sync-batch.mjs|同期batchのowner、revision、epoch、ノード/辺の検証|
|services/graph/src/sync-store.mjs|差分・全再構築とcheckpointの原子的commit|
|services/graph/src/sync-owner-worker.mjs|常駐writerと探索、1本のconnection再利用|
|services/graph/src/sync-owner.mjs|IPC、直列化、timeout、再起動・終了|
|services/graph/src/sync.mjs|poll、lease、再試行、ack、同期状態|
|services/graph/src/server.mjs|snapshot/syncモード切替、health・sync-status|
|services/graph/test/sync-fixture.mjs / sync.test.mjs|実SQL＋native Relate＋HTTPの隔離試験|
|app/src/lib/graph/contracts.ts / sync-status.ts|同期状態の契約・表示文言|
|app/src/app/dashboard/graph-explorer.tsx|現在の同期状態・最終確認日時の表示|
|app/tests/graph-sync-status.test.ts|表示・bigint revisionの契約テスト|
|services/graph/.env.example / ops/relate/compose.sync.yaml|サービス側の設定見本・C2用volume|
|ops/relate/runbook.md|C1/C2の運用・復旧・停止・検証範囲|

## 次に行う検証

1. 実Supabaseとは分離した開発用PostgreSQLで、既存migration＋0010の適用と関数権限を確認する。
2. 2接続以上の並行transactionで採番・claim・削除・初回同期との競合を検証する。必要なら元アプリのtransaction retryを限定的に設計する。
3. Linux image、volumeの権限、native SDKのロード、親子プロセス終了を確認する。
4. 実ユーザーの検証データでAPIの現在のRLSと再認可、既存機能の回帰を確認する。
5. 大きなバックログ・hub・多数の変更・同期中の探索負荷、RAM、同期遅延を測定する。

C1の予備測定ではRelateの速度優位は確認できていない。C2の実装完了を性能改善の証拠にはしない。
GraphRAG、ベクトル検索のRelate移行、本番ホスティング・課金契約、動画・GitHub/Devpost提出は今回の対象外。

## 起動と停止

実行手順はworktreeの`ops/relate/runbook.md`第7節にまとめた。
C2はGRAPH_MODE=sync、独立したdirectory、対象owner、DB接続文字列とtokenが必要。C1の既存.rlは書き換えない。
ロールバックは新規探索をfeature flagで止めてサービスを終了する。正本への逆移行は不要。
DB側triggerを有効のまま長期間止めると通知が蓄積するので、保持・監視の運用を決める。処理済み通知の自動削除は未実装。
